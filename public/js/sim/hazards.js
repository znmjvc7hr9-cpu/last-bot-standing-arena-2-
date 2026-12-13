// Arena hazards: floor saws, the hammer, the pit, kick ramps along the walls.
// All of it is deterministic from the match clock and the robots' positions, so the host's view is all a
// guest needs. The arena list (names, layouts) lives in designs.js (ARENAS).
import { v3, add, sub, mul, len, norm, dot } from './math.js';
import { ARENA } from './designs.js';

const A = ARENA.half;
export const SAW = { r: 0.055, slot: 0.075, up: 0.036 };          // blade radius, slot half-length, how far it rises
export const HAMMER = { reach: 0.34, zoneR: 0.17, len: 0.42 };     // pivot→head, strike zone radius
export const RAMP = { run: 0.085, ang: 28 * Math.PI / 180 };       // kick ramp: 8.5 cm along the floor, 28° (4.5 cm up the wall)

export class Hazards {
  constructor(m, cfg = {}) {
    this.m = m; this.cfg = cfg;
    this.saws = (cfg.saws || []).map(([x, z], i) => ({ x, z, i, up: 0, ph: i * 1.3 }));
    if (cfg.hammer) {
      const s = cfg.hammer.side || -1;                // which wall (z = s·A) the hammer stands at
      this.hammer = { s, x: cfg.hammer.x || 0, piv: v3(cfg.hammer.x || 0, 0, s * (A - 0.05)), zone: v3(cfg.hammer.x || 0, 0, s * (A - 0.05 - HAMMER.reach)), ang: 1.45, st: 'up', t: 0 };
    }
    if (cfg.pit) this.pit = { ...cfg.pit, open: 0, opened: false };
    if (cfg.ramps) {
      // a sloped plane across each wall-floor corner, starting RAMP.run from the wall. Shallow (28°) and slippery,
      // so a robot driven into it gets kicked up and slides back, instead of standing on its end against the wall
      const sn = Math.sin(RAMP.ang), cs = Math.cos(RAMP.ang), d = -sn * (A - RAMP.run);
      m.world.addPlane(v3(-sn, cs, 0), d, 0.25, 0.15, 'ramp');
      m.world.addPlane(v3(sn, cs, 0), d, 0.25, 0.15, 'ramp');
      m.world.addPlane(v3(0, cs, -sn), d, 0.25, 0.15, 'ramp');
      m.world.addPlane(v3(0, cs, sn), d, 0.25, 0.15, 'ramp');
    }
  }
  // places a careful driver stays away from: {x, z, r, kind}
  zones() {
    const Z = [];
    for (const s of this.saws) Z.push({ x: s.x, z: s.z, r: SAW.slot + 0.05, kind: 'saw', live: s.up > 0.05 || this.sawPhase(s) > 0.75 });
    if (this.hammer) Z.push({ x: this.hammer.zone.x, z: this.hammer.zone.z, r: HAMMER.zoneR + 0.04, kind: 'hammer', live: this.hammer.st !== 'raise' });
    if (this.pit) Z.push({ x: this.pit.x, z: this.pit.z, r: this.pit.h * 1.45, kind: 'pit', live: this.pit.opened || this.m.fightT > this.pit.at - 6 });
    return Z;
  }
  sawPhase(s) { const T = this.cfg.sawCycle || 5; return ((this.m.fightT + s.ph) % T) / T; }
  step(dt) {
    const m = this.m, live = m.state === 'fight';
    // ---- saws: rise for part of every cycle; anything above an up saw gets cut and kicked
    for (const s of this.saws) {
      const ph = this.sawPhase(s), on = live && ph > 1 - (this.cfg.sawUp || 0.32);
      s.up += ((on ? 1 : 0) - s.up) * Math.min(1, dt * 14);
      if (s.up < 0.3) continue;
      for (const r of m.robots) {
        if (r.pitted) continue;
        const B = r.body, dx = B.pos.x - s.x, dz = B.pos.z - s.z;
        if (Math.abs(dx) > SAW.slot + 0.06 || Math.abs(dz) > 0.07 || B.pos.y > 0.09) continue;
        if (!m.cooled('saw' + s.i + r.idx, 0.22)) continue;
        const p = v3(s.x + Math.max(-SAW.slot, Math.min(SAW.slot, dx)) * 0.6, 0.004, s.z);
        const E = 9 + 9 * s.up;
        r.damage(E, p, null);
        // the blade spins along the slot: it throws the robot along x and up
        B.applyImpulse(v3((Math.random() < 0.5 ? -1 : 1) * 0.12, 0.32 + Math.random() * 0.12, (Math.random() - 0.5) * 0.08), p);
        this.credit(r, E);
        m.fx.push({ k: 'hit', p, n: v3(0, 1, 0), E, kind: 'saw', t: r.idx, lp: lpOf(r, p) });
        r.log('sawlog' + Math.floor(m.t / 4), 'CUT BY A FLOOR SAW', 'warn');
      }
    }
    // ---- hammer: waits for a robot in its zone, winds up, slams down
    const H = this.hammer;
    if (H) {
      H.t += dt;
      const inZone = m.robots.filter((r) => !r.pitted && Math.hypot(r.body.pos.x - H.zone.x, r.body.pos.z - H.zone.z) < HAMMER.zoneR);
      if (H.st === 'up' && live && inZone.length) { H.st = 'wind'; H.t = 0; }
      else if (H.st === 'wind') { H.ang = 1.45 + Math.min(1, H.t / 0.45) * 0.25; if (H.t > 0.45) { H.st = 'strike'; H.t = 0; } }
      else if (H.st === 'strike') {
        H.ang = 1.7 * (1 - Math.min(1, H.t / 0.12));
        if (H.t >= 0.12) {
          H.st = 'down'; H.t = 0; H.ang = 0;
          for (const r of inZone) {
            const B = r.body, top = add(B.pos, mul(r.body.dirWorld(v3(0, 1, 0)), 0.02 * Math.sign(r.up.y || 1)));
            const p = v3(B.pos.x, B.pos.y + 0.025, B.pos.z), E = 42;
            r.damage(E, p, null);
            B.applyImpulse(v3(0, -0.6, 0), top);
            B.applyImpulse(v3((Math.random() - 0.5) * 0.3, 0.25, -H.s * 0.25), add(B.pos, v3((Math.random() - 0.5) * 0.06, 0, 0)));
            this.credit(r, E);
            m.fx.push({ k: 'hit', p, n: v3(0, 1, 0), E, kind: 'hammer', t: r.idx, lp: lpOf(r, p) });
            m.log(r, 'SMASHED BY THE HAMMER', 'warn');
          }
          m.fx.push({ k: 'thud', p: H.zone });
        }
      } else if (H.st === 'down' && H.t > 0.5) { H.st = 'raise'; H.t = 0; }
      else if (H.st === 'raise') { H.ang = 1.45 * Math.min(1, H.t / 1.1); if (H.t > 3.2) { H.st = 'up'; H.t = 0; } }
    }
    // ---- pit: opens part-way through the fight; a robot whose middle goes over it falls in
    const P = this.pit;
    if (P) {
      if (live && !P.opened && m.fightT >= P.at) { P.opened = true; m.log(null, 'THE PIT IS OPEN!', 'info'); }
      if (P.opened) P.open = Math.min(1, P.open + dt * 1.2);
      for (const r of m.robots) {
        const B = r.body;
        if (r.pitted) { r.fall += dt; B.pos.y = r.pitY - 2.2 * r.fall * r.fall; B.v = v3(0, 0, 0); if (r.fall > 1.2) B.pos.y = -0.6; continue; }
        if (P.open < 0.8) continue;
        if (Math.abs(B.pos.x - P.x) < P.h - 0.015 && Math.abs(B.pos.z - P.z) < P.h - 0.015) {
          r.pitted = true; r.fall = 0; r.pitY = B.pos.y; m.world.remove(B);
          r.out = true; r.outWhy = 'IN THE PIT';
          this.credit(r, 0, true);
          m.log(r, 'FELL INTO THE PIT', 'bad');
          m.fx.push({ k: 'hit', p: v3(B.pos.x, 0.01, B.pos.z), n: v3(0, 1, 0), E: 30, kind: 'pit', t: r.idx, lp: [0, -0.02, 0] });
        }
      }
    }
  }
  // hazard damage counts for whoever pushed the robot there (if they touched it in the last 2.5 s)
  credit(r, E, ko) {
    const lb = r.lastHitBy;
    if (lb && lb.r && this.m.t - lb.t < 2.5) { lb.r.stats.dealt += E * 0.6; if (ko) lb.r.stats.dealt += 25; }
  }
  view() {
    return { s: this.saws.map((s) => +s.up.toFixed(2)), h: this.hammer ? +this.hammer.ang.toFixed(3) : null, p: this.pit ? +this.pit.open.toFixed(2) : null };
  }
}
function lpOf(r, p) { const l = r.body.toLocal(p); return [+l.x.toFixed(4), +l.y.toFixed(4), +l.z.toFixed(4)]; }
