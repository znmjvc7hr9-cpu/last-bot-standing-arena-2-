// Bot driver. Sees the robots like a person at the arena would (positions, speeds, its own telemetry)
// and drives with the same stick and weapon switch as a player. Levels: easy / normal / hard.
import { sub, add, mul, norm, len, dot, clamp, angWrap, v3 } from './math.js';

// thrMax: how hard it drives; idle: [every s, for s] pauses where it just sits and looks around;
// wpn: share of the time its weapon is on; flip: chance DOORSTOP fires when it could.
const LV = {
  dummy: { gain: 1.0, lead: 0, react: 0.5, wobble: 0.8, care: 0, thrMax: 0.3, idle: [3, 2.5], wpn: 0, flip: 0, wander: true },
  easy: { gain: 1.0, lead: 0, react: 0.45, wobble: 1.0, care: 0, thrMax: 0.35, idle: [3, 2.5], wpn: 0.25, flip: 0.15 },
  normal: { gain: 1.7, lead: 0.05, react: 0.25, wobble: 0.4, care: 1, thrMax: 0.6, idle: [6, 1.5], wpn: 0.6, flip: 0.45 },
  hard: { gain: 3.2, lead: 0.18, react: 0.05, wobble: 0.04, care: 2, thrMax: 1, idle: null, wpn: 1, flip: 1 },
};
export const BOT_LEVELS = Object.keys(LV);
const heading = (d) => Math.atan2(-d.z, d.x);

export class Bot {
  constructor(match, idx, level = 'normal') {
    this.m = match; this.me = match.robots[idx]; this.foe = match.robots[1 - idx]; this.L = LV[level] || LV.normal;
    this.t = 0; this.next = 0; this.mode = 'hunt'; this.modeT = 0; this.stuckT = 0; this.flank = Math.random() < 0.5 ? 1 : -1;
    this.out = { thr: 0, turn: 0, weapon: false };
  }
  hazards(tgt, dist) {
    const B = this.me.body, F = this.foe.body, L = this.L, Z = this.m.hz.zones();
    if (!Z.length) return tgt;
    // a pusher (no spinning weapon) close to the foe drives it into the nearest live hazard
    if (!this.me.weapon && L.care && dist < 0.6 && this.mode === 'hunt') {
      let best = null, bd = 0.55;
      for (const z of Z) { if (!z.live) continue; const d = Math.hypot(F.pos.x - z.x, F.pos.z - z.z); if (d < bd) { bd = d; best = z; } }
      if (best) {
        const dir = norm(v3(best.x - F.pos.x, 0, best.z - F.pos.z));
        const behind = dot(norm(v3(B.pos.x - F.pos.x, 0, B.pos.z - F.pos.z)), dir) < -0.5;
        tgt = behind ? add(F.pos, mul(dir, 0.3)) : add(F.pos, mul(dir, -0.2));
      }
    }
    // stay out: careful bots avoid every live hazard, easy ones only the pit
    for (const z of Z) {
      if (!z.live || (!L.care && z.kind !== 'pit')) continue;
      const c = v3(z.x, 0, z.z), r = z.r + 0.1;
      if (len(sub(B.pos, c)) < r) return add(B.pos, mul(norm(sub(B.pos, c)), 0.4));      // inside: get out
      // does the straight line to the target cross the zone? then go round it
      const d = sub(tgt, B.pos), L2 = d.x * d.x + d.z * d.z || 1e-6, k = Math.max(0, Math.min(1, ((c.x - B.pos.x) * d.x + (c.z - B.pos.z) * d.z) / L2));
      const p = add(B.pos, mul(d, k));
      if (len(sub(p, c)) < r && len(sub(tgt, c)) > r * 0.6) {
        const side = norm(sub(p, c)); const s2 = len(side) > 0.01 ? side : v3(-d.z, 0, d.x);
        return add(c, mul(norm(s2), r + 0.12));
      }
    }
    return tgt;
  }
  update(dt) {
    this.t += dt;
    const inp = this.me.input;
    if (this.t < this.next) { Object.assign(inp, this.out); return; }
    this.next = this.t + this.L.react * (0.6 + Math.random() * 0.8);
    const el = this.t - (this.lastDec || 0); this.lastDec = this.t;
    const me = this.me, foe = this.foe, B = me.body, F = foe.body, L = this.L;
    const fwdW = B.dirWorld(v3(1, 0, 0)), myH = heading(fwdW);
    const foeFwd = F.dirWorld(v3(1, 0, 0));
    const speed = Math.hypot(B.v.x, B.v.z);
    let tgt = add(F.pos, mul(v3(F.v.x, 0, F.v.z), L.lead));
    const W = me.weapon, tm = me.telemetry();
    // where am I relative to the foe's weapon?
    const fromFoe = norm(sub(B.pos, F.pos));
    const inFoeArc = foe.weapon && !foe.weapon.broken && Math.abs(foe.weapon.omega) > 200 && dot(foeFwd, fromFoe) > 0.55;
    const dist = len(sub(F.pos, B.pos));
    // weapon switch: keep it spinning, let it cool when it is cooking
    let weapon = false;
    // weaker bots forget to switch the weapon on, sometimes for a while
    if (this.t > (this.wpnT || 0)) { this.wpnT = this.t + 2 + Math.random() * 3; this.wpnOk = Math.random() < L.wpn; }
    if (W && !W.broken && this.wpnOk) {
      weapon = true;
      if (L.care && dist > 0.9 && me.bat.soc < 0.85) weapon = false;          // save the battery, spin up on the way in
      if (tm.w[1] > 125 && L.care) weapon = dist < 0.25;
    }
    // modes
    this.modeT -= el;
    if (this.mode === 'back' && this.modeT <= 0) this.mode = 'hunt';
    if (this.mode === 'hunt') {
      if (W && Math.abs(W.omega) < W.wFree * 0.35 && dist < 0.3 && L.care) { this.mode = 'back'; this.modeT = 0.45; }
      if (!W && inFoeArc && dist < 0.55) {         // wedge: go round the weapon and hit the side
        const side = v3(-foeFwd.z * this.flank, 0, foeFwd.x * this.flank);
        tgt = add(F.pos, add(mul(side, 0.32), mul(foeFwd, -0.1)));
      }
    }
    // stuck against something?
    if (Math.abs(this.out.thr) > 0.5 && speed < 0.04) this.stuckT += el; else this.stuckT = Math.max(0, this.stuckT - el);
    if (this.stuckT > 0.7) {                       // pushing into nothing: if we were reversing, drive out towards the middle instead
      this.mode = this.out.thr < 0 ? 'center' : 'back'; this.modeT = 0.6; this.stuckT = 0; this.flank *= -1;
    }
    // staying still too long = counted out: drive somewhere, anywhere
    if (me.count.t > 3 && this.mode === 'hunt') { this.mode = 'center'; this.modeT = 0.7; }
    if (this.mode === 'center' && this.modeT <= 0) this.mode = 'hunt';
    if (this.mode === 'center') tgt = v3(0, 0, 0);

    // arena hazards: push the other robot into them, and keep out of them yourself
    if (this.m.hz) tgt = this.hazards(tgt, dist);
    const to = sub(tgt, B.pos), err = angWrap(heading(to) - myH) + (Math.random() - 0.5) * L.wobble;
    let thr, turn;
    // pauses: easy bots stop and dither now and then
    if (L.idle && this.t > (this.idleNext || (this.idleNext = this.t + L.idle[0] * (0.5 + Math.random())))) {
      this.idleUntil = this.t + L.idle[1] * (0.6 + Math.random() * 0.8); this.idleNext = this.idleUntil + L.idle[0] * (0.5 + Math.random());
    }
    if (L.wander && this.mode === 'hunt') {                   // the dummy just cruises around the arena
      if (!this.wp || len(sub(this.wp, B.pos)) < 0.2 || this.t > (this.wpT || 0)) { this.wp = v3((Math.random() - 0.5) * 1.6, 0, (Math.random() - 0.5) * 1.6); this.wpT = this.t + 5; }
      tgt = this.wp;
    }
    if (this.mode === 'back') {
      thr = -0.9; turn = 0.6 * this.flank;
      const behind = add(B.pos, mul(fwdW, -0.2));     // never reverse into a wall
      if (Math.max(Math.abs(behind.x), Math.abs(behind.z)) > 1.12) { this.mode = 'center'; this.modeT = 0.6; }
    }
    else {
      turn = clamp(-err * L.gain, -1, 1);
      thr = clamp(Math.cos(err) * 1.3, -0.2, 1);
      if (Math.abs(err) > 1.2) thr = 0.1;
      // spinner: do not ram the wall with the weapon at full speed
      const A = 1.2;
      const nearWall = Math.max(Math.abs(B.pos.x), Math.abs(B.pos.z)) > A - 0.2;
      if (nearWall && W && dist > 0.4) thr = Math.min(thr, 0.5);
      // spinners: don't plough the weapon into the wall when the target isn't there
      const ahead = add(B.pos, mul(fwdW, 0.3));
      if (W && dist > 0.35 && Math.max(Math.abs(ahead.x), Math.abs(ahead.z)) > A - 0.08) {
        const toC = angWrap(heading(sub(v3(0, 0, 0), B.pos)) - myH);
        turn = clamp(-toC * 2.5, -1, 1); thr = Math.min(thr, 0.35);
      }
    }
    // DOORSTOP: one lift when the foe sits on the wedge
    if (me.d.wedge) {
      const lp = B.toLocal(F.pos), up = me.up.y >= 0 ? 1 : 1;
      const ahead = lp.x > 0.04 && lp.x < 0.27 && Math.abs(lp.z) < 0.13;      // the other robot is over the wedge
      if (ahead && up && this.t > (this.liftT || 0)) { this.liftT = this.t + 0.9 + Math.random() * 0.5; if (Math.random() < L.flip) this.btn = !this.btn; }
      weapon = !!this.btn;
    }
    if (this.mode !== 'back' && this.mode !== 'center') thr *= L.thrMax;
    else thr *= Math.max(0.6, L.thrMax);
    if (this.idleUntil && this.t < this.idleUntil && me.count.t < 4) { thr = 0; turn = Math.sin(this.t * 2) * 0.3; }
    this.out = { thr, turn, weapon };
    Object.assign(inp, this.out);
  }
}
