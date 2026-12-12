// Bot driver. Sees the robots like a person at the arena would (positions, speeds, its own telemetry)
// and drives with the same stick and weapon switch as a player. Levels: easy / normal / hard.
import { sub, add, mul, norm, len, dot, clamp, angWrap, v3 } from './math.js';

const LV = { easy: { gain: 1.6, lead: 0.05, react: 0.22, wobble: 0.35, care: 0 }, normal: { gain: 2.4, lead: 0.12, react: 0.12, wobble: 0.15, care: 1 }, hard: { gain: 3.2, lead: 0.18, react: 0.05, wobble: 0.04, care: 2 } };
const heading = (d) => Math.atan2(-d.z, d.x);

export class Bot {
  constructor(match, idx, level = 'normal') {
    this.m = match; this.me = match.robots[idx]; this.foe = match.robots[1 - idx]; this.L = LV[level] || LV.normal;
    this.t = 0; this.next = 0; this.mode = 'hunt'; this.modeT = 0; this.stuckT = 0; this.flank = Math.random() < 0.5 ? 1 : -1;
    this.out = { thr: 0, turn: 0, weapon: false };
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
    if (W && !W.broken) {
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

    const to = sub(tgt, B.pos), err = angWrap(heading(to) - myH) + (Math.random() - 0.5) * L.wobble;
    let thr, turn;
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
      const ahead = dot(norm(sub(F.pos, B.pos)), fwdW) > 0.8;
      if (ahead && dist < 0.2 && this.t > (this.liftT || 0)) { this.liftT = this.t + 0.9 + Math.random() * 0.5; this.btn = !this.btn; }
      weapon = !!this.btn;
    }
    this.out = { thr, turn, weapon };
    Object.assign(inp, this.out);
  }
}
