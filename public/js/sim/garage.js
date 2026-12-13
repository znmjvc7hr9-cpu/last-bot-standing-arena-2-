// GARAGE: your own robot from real-world parts (parts.js) on one of three proven frames.
// Hard limits: 500 g (the class) and a parts budget, so you can't take the best of everything.
// You also place the electronics inside the frame and route the wires: that moves the centre of mass,
// and decides what a dent can cut or crush.
// build -> design (the same format as designs.js), so the simulation, renderer and x-ray need no changes.
import { DESIGNS } from './designs.js';
import * as P from './parts.js';
export { SPEC_HELP } from './parts.js';
export const PARTS = P;

export const MAX_G = 500;
export const BUDGET = 280;           // $ for parts
const RPM = (r) => r * 2 * Math.PI / 60;
const mm = (x) => x / 1000;

// armor materials: density g/cm3, price $/cm3, strength per mm (relative to aluminium), allowed thicknesses
export const MATERIALS = {
  pla: { name: 'PLA (3D PRINT)', short: 'PLA', rho: 1.24, usd: 0.06, str: 0.45, t: [2, 3, 4, 5, 6], note: 'Cheap and light. Cracks and shatters.' },
  tpu: { name: 'TPU (FLEXIBLE PRINT)', short: 'TPU', rho: 1.21, usd: 0.12, str: 0.55, t: [2, 3, 4, 5, 6], note: 'Bends instead of cracking. Soaks up hits.' },
  pc: { name: 'POLYCARBONATE', short: 'POLYCARB.', rho: 1.2, usd: 0.15, str: 0.6, t: [2, 3, 4, 5], note: 'Tough clear plastic.' },
  uhmw: { name: 'UHMW PLASTIC', short: 'UHMW', rho: 0.94, usd: 0.12, str: 0.55, t: [3, 4, 5, 6], note: 'Light and slippery.' },
  al: { name: 'ALUMINIUM 6061', short: 'ALUMINIUM', rho: 2.7, usd: 0.35, str: 1.0, t: [1, 1.5, 2, 3, 4], note: 'The all-rounder. Dents rather than cracks.' },
  ti: { name: 'TITANIUM GR5', short: 'TITANIUM', rho: 4.43, usd: 2.4, str: 1.7, t: [1, 1.5, 2, 2.5, 3], note: 'Strongest for its weight. Expensive.' },
  hardox: { name: 'HARDOX STEEL', short: 'HARDOX', rho: 7.85, usd: 0.9, str: 2.2, t: [1, 1.5, 2, 2.5, 3], note: 'Hardest. Very heavy.' },
};
export const GROUPS = { plates: ['top', 'bottom'], front: ['front'], back: ['back'], sides: ['left', 'right'] };
export const GROUP_NAMES = { plates: 'TOP + BOTTOM PLATES', front: 'FRONT', back: 'BACK', sides: 'SIDES' };
export const FRAMES = {
  pla: { name: 'PRINTED FRAME (PLA)', g: -18, usd: 6, tough: 70, crackE: 14, note: 'Light and cheap. Cracks early.' },
  al: { name: 'ALUMINIUM FRAME', g: 0, usd: 30, tough: 155, crackE: 29, note: 'The standard.' },
  ti: { name: 'TITANIUM FRAME', g: 14, usd: 85, tough: 220, crackE: 40, note: 'Bends, rarely cracks. Heavy and expensive.' },
};

export const LAYOUTS = {
  bar: { base: 'fang', name: 'BAR SPINNER · 2WD', short: 'BAR SPINNER',
    guide: [
      'A horizontal bar spinner wins with ENERGY: a long, heavy bar at a high speed. Aim for 50 J or more.',
      'Energy is useless if it takes forever to come back: keep the spin-up under ~2 s (bigger ESC, belt reduction, smaller bar).',
      'The weapon ESC pulls a lot of current: the battery must deliver it (mAh × C), or the voltage sags and the receiver browns out.',
      'Two wheels: the robot balances over the axle. Keep heavy parts (the battery) close to the axle, slightly in front of it.',
      'Hits come from the side and the front: side armor, and wires routed away from the edges, keep you alive.',
    ] },
  drum: { base: 'thumper', name: 'DRUM · 4WD', short: 'DRUM',
    guide: [
      'A drum hits low and throws robots up. It must be SMALLER than your wheels, or it scrapes the floor.',
      'A drum spins very fast (direct drive, high KV): spin-up is quick, so a 20–30 A ESC is plenty.',
      'You drive INTO the other robot: front armor matters most, and 4WD with good grip pushes it onto the drum.',
      'The weapon motor sits inside the frame behind the drum: leave room for it and keep its wires short.',
      'Flipped over, the drum still works (it reverses by itself), so armor the bottom like the top.',
    ] },
  wedge: { base: 'doorstop', name: 'FLIPPER · 4WD', short: 'FLIPPER',
    guide: [
      'A flipper wins by CONTROL: get the wedge under the other robot, fire, and let walls and landings do the damage.',
      'You need PUSH: strong, slow motors (100:1), grippy rubber wheels and a big enough drive ESC.',
      'Spinners will hit you: put your weight into armor, especially the front wedge plate.',
      'The flipper linkage sits behind the wedge: a dent in the front plate can jam it, so keep the front thick.',
      'No weapon ESC: that saves weight and current for armor and drive.',
    ] },
};

// the factory robots as builds (also the starting point of every garage slot)
export const STOCK = {
  bar: { layout: 'bar', frame: 'al', drive: 'hp-75', desc: 'dual-5a', wheels: 'rub-60', battery: '2s-650',
    wmotor: '2205-2300', wesc: 'bl-20a', belt: 2, wmat: 'steel', bar: { len: 170, t: 3 },
    armor: { plates: ['pc', 3], front: ['hardox', 2], back: ['al', 3], sides: ['ti', 2] } },
  drum: { layout: 'drum', frame: 'al', drive: 'hp-75', desc: 'dual-5a', wheels: 'rub-60', battery: '2s-650',
    wmotor: '2205-2300', wesc: 'bl-20a', belt: 1, wmat: 'al', drum: { d: 50, w: 72, wall: 2 },
    armor: { plates: ['pc', 3], front: ['al', 3], back: ['al', 2], sides: ['ti', 1.5] } },
  wedge: { layout: 'wedge', frame: 'al', drive: 'hp-100', desc: 'dual-5a', wheels: 'rub-60', battery: '2s-650', flip: 'std',
    armor: { plates: ['ti', 1], front: ['hardox', 2], back: ['al', 2], sides: ['ti', 1.5] } },
};
export const clone = (o) => JSON.parse(JSON.stringify(o));
const COVER = 0.6;     // plates are pocketed / cut around wheels and switches: ~60 % of the bounding face

// ------------------------------------------------------------------ geometry of a frame: room inside, keep-outs
export const COMP_NAMES = { battery: 'BATTERY', esc: 'DRIVE ESC', wesc: 'WEAPON ESC', rx: 'RECEIVER' };
export function frameGeom(b) {
  const L = LAYOUTS[b.layout], d = DESIGNS[L.base];
  const ch = d.shapes.find((s) => s.tag === 'chassis'), [cx] = ch.c, [hx, hy, hz] = ch.h;
  const w = 0.003;                                     // frame wall
  const room = { x0: cx - hx + w, x1: cx + hx - w, z0: -hz + w, z1: hz - w };
  const wh = P.WHEELS[b.wheels], dm = P.DRIVE_MOTORS[b.drive], wr = mm(wh.d) / 2;
  const mLen = mm(dm.len || 28), mDia = mm(dm.dia || 12);
  const keep = [], motors = [];
  for (const wl of d.wheels) {
    const [x, , z] = wl.hub, s = Math.sign(z), az = Math.abs(z);
    const inside = az < hz;                             // the wheel sits inside the frame (in a wheel well)
    let zIn;                                            // where the motor's inner end is
    if (inside) {
      const wz0 = az - mm(wh.w) / 2 - 0.002;
      keep.push({ name: 'WHEEL', x0: x - wr - 0.003, x1: x + wr + 0.003, z0: s > 0 ? wz0 : -hz, z1: s > 0 ? hz : -wz0 });
      zIn = wz0 - mLen;
      keep.push({ name: wl.id + ' MOTOR', x0: x - mDia / 2, x1: x + mDia / 2, z0: s > 0 ? zIn : -wz0, z1: s > 0 ? wz0 : -zIn });
    } else {
      zIn = hz - mLen;
      keep.push({ name: wl.id + ' MOTOR', x0: x - mDia / 2, x1: x + mDia / 2, z0: s > 0 ? zIn : -hz, z1: s > 0 ? hz : -zIn });
    }
    motors.push({ id: wl.id, p: [x, s * Math.max(0.004, zIn)] });
  }
  let wmotor = null, flip = null;
  if (b.layout === 'bar') { keep.push({ name: 'WEAPON MOUNT', x0: cx + hx - 0.016, x1: cx + hx, z0: -0.017, z1: 0.017 }); wmotor = [cx + hx - 0.016, 0]; }
  if (b.layout === 'drum') { const r = mm(P.WEAPON_MOTORS[b.wmotor].dia) / 2 + 0.001; keep.push({ name: 'WEAPON MOTOR', x0: 0.02 - r, x1: 0.02 + r, z0: -r, z1: r }); wmotor = [0.02 - r, 0]; }
  if (b.layout === 'wedge') { const hxp = d.wedge.hinge[0]; keep.push({ name: 'FLIPPER LINKAGE', x0: hxp - 0.034, x1: Math.min(room.x1, hxp), z0: -0.016, z1: 0.016 }); flip = [hxp - 0.034, 0]; }
  return { room, keep, motors, wmotor, flip, hy, cx, hx, hz, wheels: d.wheels.map((x) => ({ id: x.id, x: x.hub[0], z: x.hub[2], r: wr, w: mm(wh.w) })), rails: !!d.shapes.find((s) => s.tag === 'rail') };
}
export function compSize(b, k, rot) {
  const fp = k === 'battery' ? P.BATTERIES[b.battery].fp : k === 'esc' ? P.DRIVE_ESCS[b.desc].fp : k === 'wesc' ? P.WEAPON_ESCS[b.wesc].fp : P.RECEIVER.fp;
  // fp = [length, width] in mm; by default the long side runs across the robot (z)
  return rot ? [mm(fp[0]), mm(fp[1])] : [mm(fp[1]), mm(fp[0])];
}
export function compList(b) { return b.layout === 'wedge' ? ['battery', 'esc', 'rx'] : ['battery', 'esc', 'wesc', 'rx']; }
const DEFAULT_PLACE = {
  bar: { battery: [-0.034, 0], esc: [0.034, -0.016], wesc: [0.034, 0.02], rx: [0.006, -0.028] },
  drum: { battery: [-0.058, 0], esc: [-0.02, -0.022], wesc: [-0.02, 0.022], rx: [-0.0, 0.03] },
  wedge: { battery: [-0.008, 0], esc: [-0.06, -0.022], rx: [-0.06, 0.022] },
};
function rectOf(b, k) { const p = b.place[k], [sx, sz] = compSize(b, k, p[2]); return { x0: p[0] - sx / 2, x1: p[0] + sx / 2, z0: p[1] - sz / 2, z1: p[1] + sz / 2 }; }
export { rectOf };
const overlap = (a, c) => a.x0 < c.x1 - 1e-6 && a.x1 > c.x0 + 1e-6 && a.z0 < c.z1 - 1e-6 && a.z1 > c.z0 + 1e-6;
// problems with where things sit: [{k, text}]
export function placeIssues(b) {
  const G = frameGeom(b), out = [], comps = compList(b);
  for (const k of comps) {
    const r = rectOf(b, k);
    if (r.x0 < G.room.x0 - 1e-6 || r.x1 > G.room.x1 + 1e-6 || r.z0 < G.room.z0 - 1e-6 || r.z1 > G.room.z1 + 1e-6) out.push({ k, text: COMP_NAMES[k] + ' STICKS OUT OF THE FRAME' });
    for (const ko of G.keep) if (overlap(r, ko)) { out.push({ k, text: COMP_NAMES[k] + ' OVERLAPS THE ' + ko.name }); break; }
  }
  for (let i = 0; i < comps.length; i++) for (let j = i + 1; j < comps.length; j++) if (overlap(rectOf(b, comps[i]), rectOf(b, comps[j]))) out.push({ k: comps[j], text: COMP_NAMES[comps[i]] + ' AND ' + COMP_NAMES[comps[j]] + ' OVERLAP' });
  return out;
}
// put every part that doesn't fit at the nearest free spot (used after changing parts)
export function autoPlace(b) {
  b.place = b.place || {};
  const def = DEFAULT_PLACE[b.layout];
  for (const k of compList(b)) if (!b.place[k]) b.place[k] = [...def[k], 0];
  for (const k of Object.keys(b.place)) if (!compList(b).includes(k)) delete b.place[k];
  const G = frameGeom(b), done = [];
  for (const k of compList(b)) {
    const ok = () => { const r = rectOf(b, k); if (r.x0 < G.room.x0 || r.x1 > G.room.x1 || r.z0 < G.room.z0 || r.z1 > G.room.z1) return false; if (G.keep.some((ko) => overlap(r, ko))) return false; return !done.some((o) => overlap(r, rectOf(b, o))); };
    if (!ok()) {
      const [x0, z0, rot] = b.place[k]; let found = false;
      for (const rr of [rot || 0, rot ? 0 : 1]) {
        for (let ring = 1; ring < 40 && !found; ring++) for (let i = -ring; i <= ring && !found; i++) for (let j = -ring; j <= ring && !found; j++) {
          if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
          b.place[k] = [+(x0 + i * 0.002).toFixed(4), +(z0 + j * 0.002).toFixed(4), rr];
          if (ok()) found = true;
        }
        if (found) break;
      }
      if (!found) b.place[k] = [x0, z0, rot || 0];
    }
    done.push(k);
  }
  return b;
}

// ------------------------------------------------------------------ wiring
// every wire runs from part to part through one bend point you can drag
export function wireList(b) {
  const G = frameGeom(b), pl = b.place, at = (k) => [pl[k][0], pl[k][1]];
  const W = [];
  const add = (id, name, kind, a, c) => W.push({ id, name, kind, a, b: c });
  add('bat', 'BATTERY LEAD', 'power', at('battery'), at('esc'));
  if (b.layout !== 'wedge') { add('batw', 'WEAPON POWER', 'power', at('battery'), at('wesc')); add('wpn', 'WEAPON MOTOR WIRE', 'motor', at('wesc'), G.wmotor); add('sigw', 'WEAPON SIGNAL', 'signal', at('rx'), at('wesc')); }
  else add('flip', 'FLIPPER SIGNAL', 'signal', at('rx'), G.flip);
  for (const m of G.motors) add('m' + m.id, m.id + ' MOTOR WIRE', 'motor', at('esc'), m.p);
  add('sig', 'DRIVE SIGNAL', 'signal', at('rx'), at('esc'));
  const tip = b.ant || [Math.max(G.room.x0 + 0.002, pl.rx[0] - 0.03), pl.rx[1]];
  add('ant', 'ANTENNA', 'antenna', at('rx'), tip);
  for (const w of W) {
    const wp = b.wires && b.wires[w.id];
    w.mid = wp ? wp.slice() : w.kind === 'antenna' ? null : [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2];
    w.pts = w.mid ? [w.a, w.mid, w.b] : [w.a, w.b];
    w.len = w.pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - w.pts[i][0], p[1] - w.pts[i][1]), 0);
  }
  return W;
}
// how close each wire comes to a panel a dent can push in (smallest gap per wire)
export function wireRisk(b) {
  const G = frameGeom(b), out = [];
  const sideZ = G.rails ? null : G.hz;      // with side rails, side hits land on the rails, far outside the frame
  for (const w of wireList(b)) {
    if (w.kind === 'antenna') continue;
    let best = { gap: 9, face: null };
    for (let i = 0; i < w.pts.length - 1; i++) for (let s = 0; s <= 10; s++) {
      const x = w.pts[i][0] + (w.pts[i + 1][0] - w.pts[i][0]) * s / 10, z = w.pts[i][1] + (w.pts[i + 1][1] - w.pts[i][1]) * s / 10;
      // the last few mm at a motor are unavoidable: only count the run in between
      if ((i === 0 && s === 0) || (i === w.pts.length - 2 && s === 10)) continue;
      const cand = [['front', G.cx + G.hx - x], ['back', x - (G.cx - G.hx)]];
      if (sideZ) cand.push(['left', z + sideZ], ['right', sideZ - z]);
      for (const [f, g] of cand) if (g < best.gap) best = { gap: g, face: f };
    }
    out.push({ id: w.id, name: w.name, ...best });
  }
  return out;
}

// ------------------------------------------------------------------ bill of materials
function areas(d) {
  const ch = d.shapes.find((s) => s.tag === 'chassis'), rail = d.shapes.find((s) => s.tag === 'rail'), [hx, hy, hz] = ch.h;
  const a = (u, v) => u * v * 4e4;
  const side = rail ? a(rail.h[0], rail.h[1]) : a(hx, hy);
  const front = d.wedge ? a(0.033, hz) : a(hy, hz);
  return { top: a(hx, hz), bottom: a(hx, hz), front, back: a(hy, hz), left: side, right: side };
}
function armorOf(b) { const o = {}; for (const g in GROUPS) for (const f of GROUPS[g]) o[f] = { mat: b.armor[g][0], t: b.armor[g][1] }; return o; }
export function weaponGeom(b) {
  const M = P.WEAPON_MATS[b.wmat];
  if (b.layout === 'bar') {
    const L = mm(b.bar.len), w = 0.02, t = mm(b.bar.t), cm3 = L * w * t * 1e6, m = cm3 * M.rho / 1000;
    return { name: `${M.name} BAR ${b.bar.len}×20×${b.bar.t} mm`, g: m * 1000 + 6, usd: 4 + cm3 * M.usd, I: m * (L * L + w * w) / 12, r: L / 2, len: L, c: [0.085, 0, 0] };
  }
  const ro = mm(b.drum.d) / 2, ri = ro - mm(b.drum.wall), W = mm(b.drum.w), cm3 = Math.PI * (ro * ro - ri * ri) * W * 1e6;
  const shell = cm3 * M.rho / 1000, teeth = 0.008;
  return { name: `${M.name} DRUM Ø${b.drum.d}×${b.drum.w} mm, ${b.drum.wall} mm WALL`, g: (shell + teeth) * 1000, usd: 6 + cm3 * M.usd, I: shell * (ro * ro + ri * ri) / 2 + teeth * ro * ro, r: ro, width: W, c: [0.051 + ro, 0, 0] };
}
// every line: name, grams, $, group, position [x, z] (for the centre of mass)
export function bill(b) {
  const L = LAYOUTS[b.layout], base = DESIGNS[L.base], A = areas(base), lines = [], G = frameGeom(b);
  const add = (name, g, usd, grp, pos = [0, 0]) => lines.push({ name, g, usd, grp, pos: [pos[0], pos[1]] });
  const ch = base.shapes.find((s) => s.tag === 'chassis'), cx = ch.c[0], hx = ch.h[0];
  const facePos = { top: [cx, 0], bottom: [cx, 0], front: [cx + hx, 0], back: [cx - hx, 0], left: [cx, 0], right: [cx, 0] };
  for (const g in GROUPS) {
    const [m, t] = b.armor[g], M = MATERIALS[m];
    for (const f of GROUPS[g]) { const cm3 = A[f] * COVER * t / 10; add(`${f.toUpperCase()} ARMOR: ${M.name} ${t} mm`, cm3 * M.rho, cm3 * M.usd, 'armor', facePos[f]); }
  }
  const dm = P.DRIVE_MOTORS[b.drive], wh = P.WHEELS[b.wheels];
  for (const w of base.wheels) { add(`${w.id} MOTOR: ${dm.name}`, dm.g, dm.usd, 'drive', [w.hub[0], 0]); add(`${w.id} WHEEL: ${wh.name}`, wh.g, wh.usd, 'drive', [w.hub[0], 0]); }
  const de = P.DRIVE_ESCS[b.desc]; add(de.name, de.g, de.usd, 'drive', b.place.esc);
  const bt = P.BATTERIES[b.battery]; add(bt.name, bt.g, bt.usd, 'power', b.place.battery);
  add(P.RECEIVER.name, P.RECEIVER.g, P.RECEIVER.usd, 'power', b.place.rx);
  const wl = wireList(b).reduce((s, w) => s + (w.kind === 'antenna' ? 0 : w.len), 0);
  add(`WIRING (${Math.round(wl * 1000)} mm)`, wl * P.WIRE_G_PER_M, 4, 'power', b.place.esc);
  const fr = FRAMES[b.frame]; add(fr.name, 60 + fr.g, fr.usd, 'frame', [cx, 0]);
  if (b.layout === 'wedge') { const fl = P.FLIPPERS[b.flip]; add(fl.name, fl.g, fl.usd, 'weapon', G.flip); add('HARDOX WEDGE + HINGE', 12, 6, 'weapon', [base.wedge.hinge[0], 0]); }
  else {
    const wg = weaponGeom(b), wm = P.WEAPON_MOTORS[b.wmotor], we = P.WEAPON_ESCS[b.wesc], bl = P.BELTS[b.belt];
    add(wg.name, wg.g, wg.usd, 'weapon', [wg.c[0], 0]);
    add(wm.name, wm.g, wm.usd, 'weapon', b.layout === 'bar' ? [0.085, 0] : [0.02, 0]);
    add(we.name, we.g, we.usd, 'weapon', b.place.wesc);
    if (bl.g) add(bl.name, bl.g, bl.usd, 'weapon', [wg.c[0] - 0.02, 0]);
    add('WEAPON BEARINGS + SHAFT', 10, 8, 'weapon', [wg.c[0], 0]);
  }
  return lines;
}
// the stock robot's own bill calibrates "everything else" so stock builds weigh exactly 500 g
const etcCache = {};
export function stock(layout) { return autoPlace(clone(STOCK[layout])); }
function etcOf(layout) {
  // (stock robots weigh 495 g: 5 g of room for wire routing and small changes)
  if (!etcCache[layout]) { const ln = bill(stock(layout)), g = ln.reduce((a, l) => a + l.g, 0), e = MAX_G - 5 - g; etcCache[layout] = { g: e, com: comOf([...ln, { g: e, pos: [0, 0] }]) }; }
  return etcCache[layout];
}
function comOf(lines) { let m = 0, x = 0, z = 0; for (const l of lines) { m += l.g; x += l.g * l.pos[0]; z += l.g * l.pos[1]; } return [x / m, z / m]; }
function placed(b) { const c = clone(b); if (!c.place || compList(c).some((k) => !c.place[k])) autoPlace(c); return c; }
function totals(b) { const ln = bill(b), E0 = etcOf(b.layout); ln.push({ name: 'SCREWS, STANDOFFS, AXLES, HUBS', g: E0.g, usd: 10, grp: 'frame', pos: [0, 0] }); const c = comOf(ln); return { lines: ln, g: ln.reduce((a, l) => a + l.g, 0), usd: ln.reduce((a, l) => a + l.usd, 0), com: c, shift: [c[0] - E0.com[0], c[1] - E0.com[1]] }; }

// ------------------------------------------------------------------ numbers + the checklist
export function analyze(b) {
  b = placed(b);
  const T = totals(b), g = T.g, usd = T.usd, shift = T.shift;
  const d = compile(b);
  const bat = P.BATTERIES[b.battery], V = bat.s * 3.8, dm = P.DRIVE_MOTORS[b.drive], de = P.DRIVE_ESCS[b.desc];
  const speed = (V / d.drive.K) * d.wheelR * 0.94;
  const nW = d.wheels.length, perSide = nW / 2;
  const Istall = Math.min(V / d.drive.R, d.drive.Imax);
  const push = Math.min(nW * d.drive.K * Istall * d.drive.eta / d.wheelR, d.mu * (g / 1000) * 9.81);
  let wpnE = 0, spin = 0, wI = 0;
  if (d.weapon) { const w = d.weapon.wFree * 0.95; wpnE = 0.5 * d.weapon.I * w * w; const K = (3.7 * bat.s) / d.weapon.wFree; spin = d.weapon.I * w / (K * Math.min(d.weapon.Ilim, V / d.weapon.R) * 0.88 * 0.75); wI = d.weapon.Ilim; }
  const armorJ = Object.values(d.armor).reduce((a, x) => a + x, 0);
  const maxA = bat.mah / 1000 * bat.c, peak = wI + nW * Istall * 0.6;
  const minutes = (bat.mah / 1000) / (1 + nW * 0.8 * (V / 7.6) + (d.weapon ? 0.35 * wI : 0.8)) * 60;
  const issues = placeIssues(b), risk = wireRisk(b);
  const W = [], warn = (t, lvl = 'warn') => W.push({ t, lvl });
  if (g > MAX_G) warn(`${Math.ceil(g - MAX_G)} g OVER THE 500 g LIMIT`, 'bad');
  if (usd > BUDGET) warn(`$${Math.round(usd - BUDGET)} OVER BUDGET`, 'bad');
  for (const i of issues) warn(i.text, 'bad');
  if (b.layout === 'drum' && d.weapon.r > d.wheelR - 0.0015) warn('THE DRUM IS BIGGER THAN THE WHEELS: IT SCRAPES THE FLOOR', 'bad');
  if (dm.v * 1.45 < V) warn(`${dm.v} V MOTORS ON ${bat.s}S: FAST, BUT THEY OVERHEAT`);
  if (dm.v > V * 1.3) warn(`${dm.v} V MOTORS ON ${bat.s}S: SLOW AND WEAK`);
  if (V / d.drive.R > d.drive.Imax * 1.01) warn(`THE ${de.amps} A DRIVE ESC LIMITS THE MOTORS`, 'info');
  if (peak > maxA * 0.9) warn(`PEAK CURRENT ~${Math.round(peak)} A, THE BATTERY GIVES ${Math.round(maxA)} A: VOLTAGE SAGS`);
  if (d.weapon) {
    const wm = P.WEAPON_MOTORS[b.wmotor];
    if (wI > wm.imax * 1.6) warn(`${wI} A THROUGH A ${wm.imax} A MOTOR: IT HEATS FAST`);
    if (spin > 2.5) warn(`WEAPON TAKES ~${spin.toFixed(1)} s TO SPIN UP`);
  }
  if (minutes < 3) warn(`BATTERY LASTS ONLY ~${minutes.toFixed(1)} min OF HARD FIGHTING`);
  for (const r of risk) if (r.gap < 0.009 && r.face) warn(`${r.name} RUNS ${Math.round(r.gap * 1000)} mm FROM THE ${r.face.toUpperCase()} PANEL: A DENT CAN CUT IT`);
  // checklist: what this kind of robot needs
  const C = [], chk = (ok, t) => C.push({ ok: !!ok, t });
  chk(g <= MAX_G && usd <= BUDGET, 'Within 500 g and the budget');
  chk(!issues.length, 'Everything fits inside the frame');
  chk(speed >= 0.9 && speed <= 2.4, `Sane top speed (${speed.toFixed(1)} m/s; 1–2 m/s is easy to aim)`);
  chk(push >= (b.layout === 'wedge' ? 3.8 : 3), `Pushes hard enough (${push.toFixed(1)} N)`);
  chk(minutes >= 3, `Battery lasts a 3-minute fight (~${minutes.toFixed(1)} min)`);
  chk(peak <= maxA * 0.9, `Battery delivers the peak current (${Math.round(peak)} of ${Math.round(maxA)} A)`);
  chk(dm.v * 1.45 >= V && dm.v <= V * 1.3, 'Drive motors match the battery voltage');
  if (d.weapon) {
    chk(wpnE >= (b.layout === 'bar' ? 45 : 35), `Weapon stores enough energy (${Math.round(wpnE)} J)`);
    chk(spin <= 2.2, `Weapon spins up quickly (${spin.toFixed(1)} s)`);
    if (b.layout === 'drum') chk(d.weapon.r <= d.wheelR - 0.0015, 'Drum is smaller than the wheels');
  } else {
    chk(d.armor.front >= 70, `Thick front for the wedge (${Math.round(d.armor.front)} J)`);
    chk(armorJ >= 300, `Armored all round (${Math.round(armorJ)} J)`);
  }
  if (b.layout === 'bar') chk(Math.min(d.armor.left, d.armor.right) >= 30, `Side armor takes spinner hits (${Math.round(Math.min(d.armor.left, d.armor.right))} J)`);
  if (b.layout === 'drum') chk(d.armor.front >= 35, `Front armor (${Math.round(d.armor.front)} J)`);
  chk(!risk.some((r) => r.gap < 0.009 && r.face), 'Wires routed away from the panels');
  if (b.layout === 'bar') chk(d.comAhead >= 0.002 && d.comAhead <= 0.022, `Balanced just in front of the axle (${(d.comAhead * 1000).toFixed(0)} mm)`);
  return { g: Math.ceil(g - 0.05), usd: Math.round(usd), ok: g <= MAX_G && usd <= BUDGET && !W.some((w) => w.lvl === 'bad'), lines: T.lines, speed, push, wpnE, spin, armorJ: Math.round(armorJ), minutes, peak, maxA, warnings: W, checks: C, shift, com: T.com, d, b };
}

// ------------------------------------------------------------------ build -> design
export function compile(b) {
  b = placed(b);
  const L = LAYOUTS[b.layout], base = DESIGNS[L.base], d = clone(base);
  delete d.set; delete d.bits;
  d.key = b.key || 'custom'; d.name = (b.name || 'MY ROBOT').toUpperCase().slice(0, 12); d.custom = true;
  d.blurb = 'Your own build.';
  // armor: same face, energy scales with thickness × strength
  const pan = armorOf(b), pan0 = base.panels;
  for (const f in pan) { const s = MATERIALS[pan[f].mat].str * pan[f].t, s0 = MATERIALS[pan0[f].mat].str * pan0[f].t; d.armor[f] = Math.max(6, Math.round(base.armor[f] * s / s0)); }
  d.panels = pan;
  if (['pla', 'tpu'].includes(pan.top.mat)) d.style = 'printed'; else delete d.style;
  const fr = FRAMES[b.frame]; d.frame = { mat: b.frame, name: fr.name, tough: fr.tough, crackE: fr.crackE };
  // drive from the motor's datasheet
  const dm = P.DRIVE_MOTORS[b.drive], de = P.DRIVE_ESCS[b.desc], wh = P.WHEELS[b.wheels], bat = P.BATTERIES[b.battery];
  const perSide = base.wheels.length / 2;
  d.drive = { K: dm.v / RPM(dm.rpm), R: dm.v / dm.stall + 0.15, eta: dm.eta, Imax: de.amps / perSide, C: dm.g * 0.8, G: 0.05 + dm.g * 0.002, Tburn: dm.Tburn };
  d.wheelR = mm(wh.d) / 2; d.wheelW = mm(wh.w); d.mu = wh.mu;
  const v = (bat.s * 3.8 / d.drive.K) * d.wheelR, v0 = (7.6 / base.drive.K) * base.wheelR;
  d.yawMax = Math.max(2.2, Math.min(6, base.yawMax * v / v0));
  d.battery = { cells: bat.s, ah: bat.mah / 1000, R: bat.r, C: bat.g * 0.8, G: 0.12 + bat.g * 0.002, maxA: bat.mah / 1000 * bat.c };
  // weapon
  if (b.layout === 'wedge') { const fl = P.FLIPPERS[b.flip]; d.wedge = { ...base.wedge, lift: { max: fl.max, speed: fl.speed, torque: fl.torque } }; }
  else {
    const wg = weaponGeom(b), wm = P.WEAPON_MOTORS[b.wmotor], we = P.WEAPON_ESCS[b.wesc], w = d.weapon;
    const K = 60 / (2 * Math.PI * wm.kv) * b.belt;
    w.wFree = Math.round((3.7 * bat.s) / K); w.R = wm.rm + we.rOn + 0.03; w.Ilim = we.amps; w.eta = 0.88;
    w.C = wm.g * 0.45; w.G = 0.1 + wm.g * 0.006; w.I = wg.I; w.r = wg.r; w.c = wg.c.slice();
    if (b.layout === 'bar') w.len = wg.len; else w.width = wg.width;
    const sh = d.shapes.find((s) => s.tag === 'weapon'); sh.r = wg.r; sh.c = wg.c.slice(); if (wg.width) sh.hh = wg.width / 2;
    if (b.layout === 'bar') d.parts.wmotor = [0.085, 0, 0];
  }
  // inside: where the parts sit, and the wires between them
  d.interior = {};
  for (const k of compList(b)) { const [sx, sz] = compSize(b, k, b.place[k][2]); d.interior[k] = { p: [b.place[k][0], b.place[k][1]], s: [sx, sz] }; }
  d.parts.battery = [b.place.battery[0], 0, b.place.battery[1]];
  d.parts.rx = [b.place.rx[0], 0, b.place.rx[1]];
  d.wiring = wireList(b).map((w) => ({ id: w.id, name: w.name, kind: w.kind, pts: w.pts.map((p) => [p[0], p[1]]) }));
  // centre of mass: the body origin must sit at it, so everything moves by the shift
  const T = totals(b);
  d.mass = Math.min(MAX_G, T.g) / 1000;
  shiftDesign(d, T.shift[0], T.shift[1]);
  d.comAhead = d.wheels.length === 2 ? -d.wheels[0].hub[0] : null;      // how far the centre of mass sits in front of the axle
  return d;
}
function shiftDesign(d, dx, dz) {
  const S = (p) => { p[0] -= dx; if (p.length > 2) p[2] -= dz; };
  for (const s of d.shapes) S(s.c);
  for (const w of d.wheels) S(w.hub);
  if (d.weapon) S(d.weapon.c);
  for (const k in d.parts) S(d.parts[k]);
  if (d.wedge) d.wedge = { ...d.wedge, hinge: [d.wedge.hinge[0] - dx, d.wedge.hinge[1]], tip: [d.wedge.tip[0] - dx, d.wedge.tip[1]] };
  if (d.interior) for (const k in d.interior) { d.interior[k].p[0] -= dx; d.interior[k].p[1] -= dz; }
  if (d.wiring) for (const w of d.wiring) for (const p of w.pts) { p[0] -= dx; p[1] -= dz; }
  d.comShift = [dx, dz];
}

// ------------------------------------------------------------------ checks
export function validShape(b) {
  if (!b || !LAYOUTS[b.layout] || !FRAMES[b.frame] || !P.DRIVE_MOTORS[b.drive] || !P.DRIVE_ESCS[b.desc] || !P.WHEELS[b.wheels] || !P.BATTERIES[b.battery]) return false;
  for (const g in GROUPS) { const a = b.armor && b.armor[g]; if (!a || !MATERIALS[a[0]] || !MATERIALS[a[0]].t.includes(a[1])) return false; }
  if (b.layout === 'wedge') return !!P.FLIPPERS[b.flip];
  if (!(P.WEAPON_MOTORS[b.wmotor] && P.WEAPON_ESCS[b.wesc] && P.BELTS[b.belt] && P.WEAPON_MATS[b.wmat])) return false;
  if (b.layout === 'bar') return !!b.bar && P.BAR_LEN.includes(b.bar.len) && P.BAR_T.includes(b.bar.t);
  return !!b.drum && P.DRUM_D.includes(b.drum.d) && P.DRUM_W.includes(b.drum.w) && P.DRUM_WALL.includes(b.drum.wall);
}
export function validBuild(b) {
  try {
    if (!validShape(b)) return false;
    // positions are [x, z] in metres (small numbers); a part's 3rd value is its rotation flag (0 or 1)
    const fin = (a) => Array.isArray(a) && a.length >= 2 && a.slice(0, 2).every((x) => Number.isFinite(x) && Math.abs(x) < 0.3);
    if (b.place) for (const k in b.place) if (!fin(b.place[k]) || ![0, 1, undefined].includes(b.place[k][2])) return false;
    if (b.wires) for (const k in b.wires) if (!fin(b.wires[k])) return false;
    if (b.ant && !fin(b.ant)) return false;
    return analyze(b).ok;
  } catch (e) { return false; }
}
// register a build as a playable design under a key (garage slot or online player)
export function register(key, b) { DESIGNS[key] = compile({ ...b, key }); return DESIGNS[key]; }
