// Deformation: armor plates dent, bend and crack like their real material, and the dents run into what's
// behind them. A dent that reaches a tyre makes it rub (and can jam it), one that reaches the spinning weapon
// makes it drag and spark, one over a wire run can cut the wire, one into the battery crushes it.
// Big side hits bend the frame (the robot pulls to one side); big weapon hits bend the blade (it vibrates).
// Not a finite-element model (that can't run 240 times a second in a browser) — each effect is computed
// from the energy, the material's strength and thickness, and the real gaps inside the robot.
import { v3, add, sub, mul, dot, len, clamp } from './math.js';

// Y: yield strength relative to titanium grade 5 (≈ 900 MPa = 1), plastic: share of a hit that stays as a dent
// (polycarbonate springs back), brittle: tendency to crack instead of bend
export const MATS = {
  pc: { name: 'POLYCARBONATE', Y: 0.07, plastic: 0.3, brittle: 0.15 },
  uhmw: { name: 'UHMW', Y: 0.03, plastic: 0.35, brittle: 0 },
  al: { name: 'ALUMINIUM', Y: 0.3, plastic: 1, brittle: 0.25 },
  ti: { name: 'TITANIUM', Y: 0.95, plastic: 0.85, brittle: 0.05 },
  hardox: { name: 'HARDOX', Y: 1.45, plastic: 1, brittle: 0.45 },
  pla: { name: 'PLA (PRINTED)', Y: 0.06, plastic: 0.18, brittle: 0.85 },
  tpu: { name: 'TPU (PRINTED)', Y: 0.02, plastic: 0.08, brittle: 0 },
};
const KD = 750;                    // dent depth [m] = E * plastic / (Y * t_mm^2 * KD)
const MAX_DENT = 0.018;
const FACE_NAMES = { top: 'TOP PLATE', bottom: 'BOTTOM PLATE', front: 'FRONT PLATE', back: 'BACK PLATE', left: 'LEFT SIDE ARMOR', right: 'RIGHT SIDE ARMOR' };
// inward direction for each face (body-local)
const IN = { top: v3(0, -1, 0), bottom: v3(0, 1, 0), front: v3(-1, 0, 0), back: v3(1, 0, 0), left: v3(0, 0, 1), right: v3(0, 0, -1) };

export class Deform {
  constructor(robot) {
    this.r = robot;
    const d = robot.d;
    this.panels = d.panels;
    this.faces = {}; for (const f in IN) this.faces[f] = { dents: [], cracks: 0, worst: 0 };
    const core = d.shapes.find((s) => s.tag === 'chassis');
    this.core = { c: v3(...core.c), h: v3(...core.h) };
    // wire runs inside the robot (body-local segments, just under the top plate)
    const cx = core.c[0], hy = core.h[1], wy = hy - 0.008, esc = v3(cx + 0.01, wy, 0);
    const bp = v3(d.parts.battery[0], wy, d.parts.battery[2]);
    if (d.wiring) {
      // garage robots: the wires run where the builder routed them
      this.wires = d.wiring.map((w) => ({ id: w.id, name: w.name, kind: w.kind, pts: w.pts.map((p) => v3(p[0], wy, p[1])), cut: false, wheel: w.id[0] === 'm' ? robot.wheels.find((x) => 'm' + x.id === w.id) : null }));
    } else {
      this.wires = [{ id: 'bat', name: 'BATTERY LEAD', pts: [bp, esc], cut: false }];
      for (const w of robot.wheels) this.wires.push({ id: 'm' + w.id, name: w.id + ' MOTOR WIRE', pts: [esc, v3(w.hub.x, wy, w.hub.z * 0.55)], cut: false, wheel: w });
      if (robot.weapon) this.wires.push({ id: 'wpn', name: 'WEAPON MOTOR WIRE', pts: [esc, v3(robot.weapon.c.x * 0.7, wy, 0)], cut: false });
      this.wires.push({ id: 'ant', name: 'ANTENNA', pts: [v3(d.parts.rx[0], wy, d.parts.rx[2]), v3(d.parts.rx[0] - 0.035, wy, d.parts.rx[2])], cut: false });
    }
    for (const w of this.wires) { w.a = w.pts[0]; w.b = w.pts[w.pts.length - 1]; }
    // inner faces of the panels a dent can push into the wiring
    const rail = d.shapes.find((s) => s.tag === 'rail');
    this.inner = { front: core.c[0] + core.h[0], back: core.c[0] - core.h[0], side: rail ? null : core.h[2] };
    this.batBox = d.interior && d.interior.battery ? v3(d.interior.battery.s[0] / 2, 0.008, d.interior.battery.s[1] / 2) : v3(0.017, 0.008, 0.024);
    this.toe = { L: 0, R: 0 };       // frame bend: steering error of the wheels on each side [rad]
    this.weaponRub = 0;              // 0..1, a dent dragging on the weapon
    this.floorDrag = 0;
    this.flipJam = false;
    this.frame = { ...(d.frame || { mat: 'al', name: 'FRAME', tough: 150, crackE: 30 }), dmg: 0, cracks: [], wobble: 0 };
  }

  // the whole impact (not only what the armor soaked) loads the frame: it bends, and on hard hits it cracks
  frameHit(face, lp, E) {
    const R = this.r, M = R.m, F = this.frame;
    if (E < 6) return;
    F.dmg = Math.min(2, F.dmg + Math.max(0, E - 6) / F.tough);
    const side = face === 'left' ? 'L' : face === 'right' ? 'R' : lp.z < 0 ? 'L' : 'R';
    // bending: the wheels on the hit side toe in or out
    if (E > 14) {
      const k = (E - 14) * 0.0008 * (face === 'left' || face === 'right' ? 1 : 0.5) * (1 + F.dmg);
      this.toe[side] = clamp(this.toe[side] + k * (face === 'back' ? -1 : 1), -0.1, 0.1);
      if (Math.abs(this.toe[side]) > 0.02) R.log('frame' + side, 'FRAME BENT: ' + (side === 'L' ? 'LEFT' : 'RIGHT') + ' WHEELS TOED ' + (Math.abs(this.toe[side]) * 57.3).toFixed(0) + '°, PULLS TO ONE SIDE', 'warn');
    }
    // cracking: hard hits on a tired frame
    if (E > F.crackE && M.rand() < 0.2 + F.dmg * 0.45) {
      const n = F.cracks.length + 1, where = face.toUpperCase();
      F.cracks.push({ face, side, p: { ...lp } });
      M.fx.push({ k: 'crack', r: R.idx, face, p: [lp.x, lp.y, lp.z], s: 0.02, frame: true });
      if (n === 1) {
        M.log(R, F.name + ' CRACKED (' + where + '): ARMOR MOUNTS LOOSE, ' + (side === 'L' ? 'LEFT' : 'RIGHT') + ' WHEELS WOBBLE', 'bad');
        for (const k in R.armor) if (R.armor[k].on) R.armor[k].J *= 0.8;
        F.wobble = 0.03; F.wobbleSide = side; R.rx.dmg += 0.15;
      } else if (n === 2) {
        M.log(R, F.name + ' CRACKED AGAIN: ' + (side === 'L' ? 'LEFT' : 'RIGHT') + ' WHEEL POD SAGGING, BATTERY SHIFTED', 'bad');
        for (const w of R.wheels) if (w.side === side && w.on) w.rub = Math.max(w.rub || 0, 0.6);
        R.bat.dmg += 0.2; F.wobble = 0.06;
      } else if (n === 3) {
        M.log(R, F.name + ' SPLIT IN TWO: ' + (side === 'L' ? 'LEFT' : 'RIGHT') + ' WHEEL POD BROKE OFF', 'bad');
        for (const w of R.wheels) if (w.side === side && w.on) { w.on = false; M.debris(R, 'wheel', w.id, R.body.toWorld(w.hub)); }
        if (R.weapon) R.weapon.dmg += 0.4;
      }
    }
  }


  // a hit with E joules soaked by the armor of `face` at body-local point lp. Returns nothing; logs + fx through the match.
  hit(face, lp, E) {
    const pan = this.panels[face]; if (!pan || E < 0.3) return;
    const m = MATS[pan.mat] || MATS.al, t = pan.t, R = this.r, M = R.m, F = this.faces[face];
    const inward = IN[face];
    // dent depth from the energy and the plate's strength; dents near an old dent deepen it
    let depth = (E * m.plastic) / (m.Y * t * t * KD);
    depth = Math.min(depth, MAX_DENT);
    if (depth < 0.0004) return;
    const rad = 0.012 + 0.004 * t;
    let dent = F.dents.find((q) => len(sub(q.p, lp)) < q.r * 0.8);
    if (dent) dent.d = Math.min(MAX_DENT, dent.d + depth * 0.8);
    else { dent = { p: { ...lp }, r: rad, d: depth }; F.dents.push(dent); if (F.dents.length > 6) F.dents.shift(); }
    F.worst = Math.max(F.worst, dent.d);
    M.fx.push({ k: 'dent', r: R.idx, face, p: [lp.x, lp.y, lp.z], d: depth, rad: dent.r });
    if (dent.d > 0.004) R.log('dent' + face, FACE_NAMES[face] + ' DENTED ' + Math.round(dent.d * 1000) + ' mm', 'warn');
    // cracks: brittle plates crack on hard hits, ductile ones once they are dented deep
    const crackE = 6 * t * (1.2 - m.brittle);
    if ((E > crackE && M.rand() < m.brittle + 0.1) || (dent.d > 0.012 && M.rand() < 0.35)) {
      F.cracks++;
      M.fx.push({ k: 'crack', r: R.idx, face, p: [lp.x, lp.y, lp.z], s: dent.r });
      R.log('crack' + face + F.cracks, FACE_NAMES[face] + ' CRACKED', 'warn');
      if (R.armor[face].on) R.armor[face].J *= 0.75;   // a cracked plate soaks less
    }
    this.consequences(face, dent, inward);
  }

  // what the dent runs into
  consequences(face, dent, inward) {
    const R = this.r, M = R.m, d = R.d, ch = this.core;
    const tip = add(dent.p, mul(inward, dent.d));            // deepest point of the dent
    // tyres: side armor / plates pushed into a wheel
    for (const w of R.wheels) {
      if (!w.on) continue;
      const hub = w.hub, along = Math.abs(tip.x - hub.x), outer = Math.abs(hub.z) + d.wheelW / 2;
      let intr = 0;
      if (face === 'left' || face === 'right') {
        if (Math.sign(hub.z) !== (face === 'left' ? -1 : 1) || along > w.r + dent.r * 0.5) continue;
        const gap = clamp((Math.abs(dent.p.z) - (d.panels[face].t / 1000)) - outer, 0.002, 0.0035);   // beetles are packed tight: 2–3.5 mm
        intr = dent.d - gap;
      } else if (face === 'top' || face === 'bottom') {
        if (along > w.r + dent.r * 0.3 || Math.abs(Math.abs(tip.z) - Math.abs(hub.z)) > d.wheelW / 2 + dent.r * 0.5) continue;
        intr = dent.d - 0.004;
      } else continue;
      if (intr <= 0) continue;
      w.rub = clamp((w.rub || 0) + intr / 0.004, 0, 1.5);
      if (w.rub >= 1 && !w.jam) { w.jam = true; M.log(R, FACE_NAMES[face] + ' BENT INTO ' + w.id + ' WHEEL: WHEEL JAMMED', 'bad'); }
      else R.log('rub' + w.id, FACE_NAMES[face] + ' BENT INTO ' + w.id + ' WHEEL: RUBBING', 'warn');
    }
    // weapon
    const W = R.weapon;
    if (W) {
      let gap = Infinity, near = false;
      if (W.type === 'hspin' && (face === 'top' || face === 'bottom')) {
        const r = Math.hypot(tip.x - W.c.x, tip.z - W.c.z); near = r < W.r + dent.r * 0.3;
        gap = ch.h.y - d.panels[face].t / 1000 - 0.005;
      }
      if (W.type === 'drum' && face === 'front') { near = Math.abs(tip.z) < (d.weapon.width || 0.07) / 2 + 0.005; gap = (W.c.x - W.r) - (ch.c.x + ch.h.x); }
      if (near && dent.d > gap) {
        this.weaponRub = clamp(this.weaponRub + (dent.d - gap) / 0.004, 0, 1.5);
        R.log('wrub', FACE_NAMES[face] + ' BENT INTO THE WEAPON: IT DRAGS', 'bad');
      }
    }
    if (d.wedge && face === 'front' && dent.d > 0.009 && !this.flipJam) { this.flipJam = true; M.log(R, 'FRONT PLATE BENT INTO THE FLIPPER LINKAGE: FLIPPER JAMMED', 'bad'); }
    // wires under the top plate (and over the bottom one)
    if (face === 'top' || face === 'bottom') {
      for (const wr of this.wires) {
        if (wr.cut) continue;
        const dist = polyDist2D(tip, wr.pts);
        if (dist < dent.r * 0.7 && dent.d > 0.006 && M.rand() < 0.45 + (dent.d - 0.006) * 40) this.cut(wr);
      }
    } else {
      // a side/front/back panel pushed in far enough reaches the wires that run close to it
      const pl = face === 'front' ? this.inner.front : face === 'back' ? this.inner.back : this.inner.side;
      if (pl !== null && pl !== undefined) {
        for (const wr of this.wires) {
          if (wr.cut || wr.kind === 'antenna') continue;
          for (let i = 0; i < wr.pts.length - 1; i++) {
            let hit = false;
            for (let s = 1; s < 10 && !hit; s++) {
              const x = wr.pts[i].x + (wr.pts[i + 1].x - wr.pts[i].x) * s / 10, z = wr.pts[i].z + (wr.pts[i + 1].z - wr.pts[i].z) * s / 10;
              const gap = face === 'front' ? pl - x : face === 'back' ? x - pl : face === 'left' ? z + pl : pl - z;
              const along = face === 'front' || face === 'back' ? Math.abs(z - tip.z) : Math.abs(x - tip.x);
              if (along < dent.r * 0.8 && dent.d > gap + 0.001) hit = true;
            }
            if (hit) { if (M.rand() < 0.6) this.cut(wr); break; }
          }
        }
      }
    }
    // battery crushed
    const bp = R.parts.battery, bh = this.batBox;
    const inBat = Math.abs(tip.x - bp.x) < bh.x + dent.r * 0.4 && Math.abs(tip.z - bp.z) < bh.z + dent.r * 0.4;
    if (inBat) {
      const room = face === 'top' || face === 'bottom' ? 0.005 : face === 'back' ? 0.006 : 0.01;
      if (dent.d > room) {
        const crush = (dent.d - room) / 0.006;
        R.bat.dmg += crush * 0.25;
        R.log('batcrush', 'BATTERY CRUSHED BY A DENT: VOLTAGE SAGGING', 'bad');
        if (R.bat.dmg > 0.6 || crush > 1) R.puncture('BATTERY PUNCTURED BY A DENT!');
      }
    }
  }

  cut(wr) {
    const R = this.r, M = R.m;
    wr.cut = true;
    const mid = wr.pts[Math.floor(wr.pts.length / 2)];
    M.fx.push({ k: 'zap', r: R.idx, p: [mid.x, mid.y, mid.z] });
    if (wr.id === 'bat') { R.bat.state = 'dead'; M.log(R, 'BATTERY LEAD CUT: NO POWER', 'bad'); }
    else if (wr.wheel) { wr.wheel.motor.dead = true; M.log(R, wr.name + ' CUT: MOTOR DEAD', 'bad'); }
    else if (wr.id === 'wpn' && R.weapon) { R.weapon.motor.dead = true; M.log(R, 'WEAPON MOTOR WIRE CUT', 'bad'); }
    else if (wr.id === 'ant') { R.rx.antennaCut = true; M.log(R, 'ANTENNA WIRE CUT: RADIO GLITCHING', 'warn'); }
    else if (wr.id === 'batw' && R.weapon) { R.weapon.motor.dead = true; M.log(R, 'WEAPON POWER WIRE CUT: WEAPON DEAD', 'bad'); }
    else if (wr.id === 'sig') { R.sigCut = true; M.log(R, 'DRIVE SIGNAL WIRE CUT: WHEELS STOPPED', 'bad'); }
    else if (wr.id === 'sigw') { R.wsigCut = true; M.log(R, 'WEAPON SIGNAL WIRE CUT: WEAPON OFF', 'bad'); }
    else if (wr.id === 'flip') { this.flipJam = true; M.log(R, 'FLIPPER SIGNAL WIRE CUT: FLIPPER DEAD', 'bad'); }
  }

  // a weapon hit bends the blade / drum teeth: from then on it is out of balance
  weaponHit(E) {
    const W = this.r.weapon; if (!W || E < 28) return;
    W.bend = Math.min(0.12, (W.bend || 0) + (E - 28) * 0.0006);
    if (W.bend > 0.02) this.r.log('wbend', (W.type === 'hspin' ? 'BAR' : 'DRUM') + ' BENT: OUT OF BALANCE, VIBRATING', 'warn');
  }
}

function polyDist2D(p, pts) { let d = Infinity; for (let i = 0; i < pts.length - 1; i++) d = Math.min(d, segDist2D(p, pts[i], pts[i + 1])); return d; }
// distance from p to segment ab, in the plate plane (x/z)
function segDist2D(p, a, b) {
  const ab = v3(b.x - a.x, 0, b.z - a.z), ap = v3(p.x - a.x, 0, p.z - a.z);
  const L2 = ab.x * ab.x + ab.z * ab.z || 1e-9, t = clamp((ap.x * ab.x + ap.z * ab.z) / L2, 0, 1);
  return Math.hypot(ap.x - ab.x * t, ap.z - ab.z * t);
}
