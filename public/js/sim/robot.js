// One robot: physical body + drive (wheels, gearmotors) + weapon + battery + electronics + armor.
// No hit points. A robot stops when its parts stop: motors burn out, battery sags or catches fire,
// wheels get torn off, the receiver dies. Then the 10-second count (match.js) does the rest.
import { v3, add, sub, mul, dot, cross, len, norm, clamp, qaxis, qrot } from './math.js';
import { Body, boxInertia } from './physics.js';
import { DESIGNS, BATTERY_2S_650 } from './designs.js';

const AMB = 22;               // ambient °C
const V3 = (a) => v3(a[0], a[1], a[2]);

// LiPo open-circuit voltage per cell for a state of charge 0..1
function cellOCV(s) {
  const pts = [[0, 3.3], [0.05, 3.5], [0.2, 3.68], [0.5, 3.8], [0.8, 3.95], [1, 4.2]];
  s = clamp(s, 0, 1);
  for (let i = 1; i < pts.length; i++) if (s <= pts[i][0]) { const [a, va] = pts[i - 1], [b, vb] = pts[i]; return va + (vb - va) * (s - a) / (b - a); }
  return 4.2;
}

class Motor {
  constructor(p) { Object.assign(this, p); this.T = AMB; this.dmg = 0; this.dead = false; this.I = 0; this.warned = false; }
  get health() { return this.dead ? 0 : Math.max(0, 1 - this.dmg * 0.7); }
  get derate() { return this.T < 95 ? 1 : Math.max(0.15, 1 - (this.T - 95) / 70); }    // hot magnets and windings lose torque
  heat(dt, extraW = 0) {
    const P = this.I * this.I * this.R * (1 + this.dmg) + extraW;
    this.T += (P - (this.T - AMB) * this.G) / this.C * dt;
  }
}

export class Robot {
  constructor(match, idx, key, spawn, team) {
    const d = DESIGNS[key];
    this.m = match; this.idx = idx; this.key = key; this.d = d; this.team = team;
    this.name = d.name;
    this.input = { thr: 0, turn: 0, weapon: false };
    this.lastInputT = -10;
    // body
    const shapes = d.shapes.map((s) => {
      const o = { type: s.type, tag: s.tag, c: V3(s.c), mu: s.mu, e: s.e };
      if (s.type === 'box') o.h = V3(s.h);
      else { o.r = s.r; o.hh = s.hh; o.q = s.axis === 'z' ? qaxis(v3(1, 0, 0), Math.PI / 2) : s.axis === 'x' ? qaxis(v3(0, 0, 1), Math.PI / 2) : undefined; }
      return o;
    });
    this.body = new Body({
      kind: 'robot', owner: this, mass: d.mass, inertia: boxInertia(d.mass, d.dims[0], d.dims[1] * 1.6, d.dims[2]),
      pos: v3(spawn.x, d.wheelR + 0.001, spawn.z), q: qaxis(v3(0, 1, 0), spawn.yaw), shapes, linDamp: 0.08, angDamp: 0.6,
    });
    this.shapeByTag = (t) => this.body.shapes.filter((s) => s.tag === t);
    this.wedgeUp = 1;
    if (d.wedge) this.setWedge(1);
    // drive
    const nW = d.wheels.length;
    this.wheels = d.wheels.map((w) => ({
      id: w.id, hub: V3(w.hub), side: w.hub[2] < 0 ? 'L' : 'R', r: d.wheelR, angle: 0, omega: 0, on: true, contact: false, dmg: 0,
      motor: new Motor({ ...d.drive }), load: 0,
    }));
    this.k = (d.mass * 9.81 / nW) / 0.0022;                 // suspension (rubber tyre + mount) stiffness
    this.c = 2 * Math.sqrt(this.k * d.mass / nW) * 0.6;
    // weapon
    if (d.weapon) {
      const w = d.weapon, V0 = 7.4;
      const K = V0 / w.wFree;
      const Tm = K * (0.04 * V0 / w.R) * w.eta;                   // motor torque left at 96 % of free speed (air drag + bearings)
      this.weapon = {
        type: w.type, c: V3(w.c), axis: V3(w.axis), r: w.r, I: w.I, teeth: w.teeth, omega: 0, angle: 0, on: false, dir: 1,
        dmg: 0, broken: false, cAir: Math.max(1e-12, (Tm - 0.004) / Math.pow(0.96 * w.wFree, 2)),
        motor: new Motor({ K, R: w.R, eta: w.eta, Ilim: w.Ilim, C: w.C, G: w.G }), wFree: w.wFree,
      };
    } else this.weapon = null;
    // battery
    const b = BATTERY_2S_650;
    this.bat = { soc: 1, cap: b.ah * 3600, R: b.R, C: b.C, G: b.G, T: AMB, dmg: 0, I: 0, V: 8.4, state: 'ok', stateT: 0, cells: b.cells };
    this.rx = { dmg: 0, dead: false, drop: 0, brown: 0 };
    // armor
    this.armor = {}; for (const f in d.armor) this.armor[f] = { J: d.armor[f], max: d.armor[f], on: true };
    this.parts = {}; for (const p in d.parts) this.parts[p] = V3(d.parts[p]);
    this.count = { t: 0, anchor: null, yaw: 0 };
    this.out = false; this.outWhy = '';
    this.stats = { dealt: 0, hits: 0, best: 0, aggr: 0 };
    this.flags = {};   // one-shot log messages
    this.cmd = { L: 0, R: 0 };
    this.smoke = 0; this.fire = 0;
  }

  // hinged wedge: falls to the floor whichever way up the robot is
  setWedge(up) {
    this.wedgeUp = up;
    const s = this.shapeByTag('wedge')[0], w = this.d.wedge;
    const hx = w.hinge[0], hy = -w.hinge[1] * up, tx = w.tip[0], ty = -w.tip[1] * up;
    s.c = v3((hx + tx) / 2, (hy + ty) / 2, 0);
    s.q = qaxis(v3(0, 0, 1), Math.atan2(ty - hy, tx - hx));
    s.h = v3(Math.hypot(tx - hx, ty - hy) / 2, 0.0025, s.h.z);
    this.body.rebuild();
  }

  get up() { return this.body.dirWorld(v3(0, 1, 0)); }
  get inverted() { return this.up.y < 0; }
  get powered() { return this.bat.state !== 'fire' && this.bat.state !== 'dead' && this.bat.V > 4.6; }
  get controllable() { return this.powered && !this.rx.dead && this.rx.brown <= 0; }
  log(key, text, level = 'warn') { if (this.flags[key]) return; this.flags[key] = 1; this.m.log(this, text, level); }

  // ------------------------------------------------------------------ per-step simulation (before world.step)
  pre(dt) {
    const t = this.m.t, B = this.body, inp = this.input;
    if (Math.abs(inp.thr) > 0.1 || Math.abs(inp.turn) > 0.1) this.lastInputT = t;
    // electronics: brownout, glitches, dead receiver
    const rx = this.rx;
    if (rx.brown > 0) rx.brown -= dt;
    if (this.bat.V < 4.4 && this.powered && rx.brown <= 0) {
      rx.brown = 0.5;
      if (this.m.t - (this.lastBrown || -9) > 4) this.m.log(this, 'BATTERY SAG: RECEIVER BROWNED OUT', 'warn');
      this.lastBrown = this.m.t;
    }
    if (rx.drop > 0) rx.drop -= dt;
    else if (rx.dmg > 0.25 && this.m.rand() < rx.dmg * rx.dmg * 0.012) { rx.drop = 0.12 + this.m.rand() * 0.35; this.log('glitch', 'RADIO GLITCHING: LOOSE WIRE', 'warn'); }
    const ctrl = this.controllable && rx.drop <= 0 && this.m.live;
    let thr = ctrl ? clamp(inp.thr, -1, 1) : 0, turn = ctrl ? clamp(inp.turn, -1, 1) * 0.7 : 0;   // turn dual-rate, like a real transmitter
    const inv = this.inverted;
    if (inv) thr = -thr;                               // auto "invert controls", like a real transmitter switch
    // ESC low-voltage cutoff: throttle back when the pack sags
    const lvc = clamp((this.bat.V - 5.6) / 0.8, 0, 1);
    let L = clamp(thr + turn, -1, 1) * lvc, R = clamp(thr - turn, -1, 1) * lvc;
    this.cmd = { L, R };
    // hinged wedge follows gravity
    if (this.d.wedge) { const want = inv ? -1 : 1; if (want !== this.wedgeUp && Math.abs(this.up.y) > 0.3) this.setWedge(want); }

    const V = this.powered ? this.bat.V : 0;
    let Ibat = this.powered ? 0.12 : 0;                // receiver, ESCs idle
    const up = this.up, rayDir = up.y >= 0 ? mul(up, -1) : up, s = up.y >= 0 ? 1 : -1;
    const fwd = B.dirWorld(v3(1, 0, 0));
    let anyContact = false;
    for (const w of this.wheels) {
      const mot = w.motor; mot.I = 0;
      if (!w.on) continue;
      const u = w.side === 'L' ? L : R;
      const hub = B.toWorld(w.hub), Lr = w.r + 0.003;
      const hit = this.m.world.raycast(hub, rayDir, Lr, B);
      const Vm = u * V, h = mot.health * mot.derate;
      if (!hit || Math.abs(up.y) < 0.25) {
        // wheel in the air: spins up freely, almost no current
        const wf = mot.dead ? 0 : Vm / mot.K;
        w.omega += (wf - w.omega) * Math.min(1, dt * 10);
        mot.I = mot.dead ? 0 : Math.abs(u) * 0.15;
        w.contact = false; w.load = 0;
      } else {
        anyContact = true; w.contact = true;
        const x = Lr - hit.t, other = hit.body;
        let vrel = B.pointVel(hub); if (other) vrel = sub(vrel, other.pointVel(hit.p));
        const rate = dot(vrel, rayDir);
        const Fn = clamp(this.k * x + this.c * rate, 0, 60);
        w.load = Fn;
        const n = hit.n;
        const fT = norm(sub(fwd, mul(n, dot(fwd, n)))), lat = cross(n, fT);
        let vc = B.pointVel(hit.p); if (other) vc = sub(vc, other.pointVel(hit.p));
        const vl = dot(vc, fT), vlat = dot(vc, lat);
        const wRoll = s * vl / w.r;
        let I = mot.dead ? 0 : (Vm - mot.K * wRoll) / mot.R;
        I = clamp(I, -mot.Imax, mot.Imax);
        let T = mot.K * I * mot.eta * h;
        let Fd = s * T / w.r;
        const mu = 0.95 * (1 - w.dmg * 0.4), lim = mu * Fn;
        w.omega = wRoll;
        if (Math.abs(Fd) > lim) {          // wheelspin: force limited by grip, motor spins to where its torque matches
          Fd = Math.sign(Fd) * lim * 0.88;
          const Ts = Math.abs(Fd) * w.r;
          I = Math.sign(I) * Math.min(Math.abs(I), Ts / Math.max(1e-6, mot.K * mot.eta * h));
          w.omega = mot.dead ? wRoll : (Vm - I * mot.R) / mot.K;
        }
        mot.I = I;
        let Flat = clamp(-26 * vlat, -mu * Fn, mu * Fn);
        const tot = Math.hypot(Fd, Flat);                    // friction circle: grip is shared by drive and side forces
        if (tot > mu * Fn) { const k = mu * Fn / tot; Fd *= k; Flat *= k; }
        const Froll = -clamp(vl * 3, -1, 1) * 0.015 * Fn;
        const F = add(add(mul(n, Fn), mul(fT, Fd + Froll)), mul(lat, Flat));
        B.applyForce(F, hit.p);
        if (other && other.invMass) other.applyForce(mul(F, -1), hit.p);
      }
      w.angle += w.omega * dt;
      Ibat += Math.max(0, u * mot.I) + Math.abs(mot.I) * 0.05;
    }
    this.grounded = anyContact;

    // weapon
    const W = this.weapon;
    if (W) {
      const mot = W.motor; mot.I = 0;
      if (W.type === 'drum') W.dir = inv ? -1 : 1;          // the drum always kicks up
      const want = ctrl && inp.weapon && !W.broken && !mot.dead;
      W.on = want;
      if (want) {
        const tgt = W.dir * W.wFree * 1.2;
        const u = clamp((tgt - W.omega) / (W.wFree * 0.15), -1, 1);
        let I = (u * V - mot.K * W.omega) / mot.R;
        // the ESC holds back so the pack doesn't sag below ~5.8 V (otherwise the receiver would brown out)
        const bat = this.bat, Rint = bat.R * (1 + bat.dmg * 4);
        const room = Math.max(0, (bat.cells * cellOCV(bat.soc) - 5.8) / Rint - Ibat);
        const lim = Math.min(mot.Ilim * lvc, room);
        I = clamp(I, -lim, lim);
        mot.I = I;
        Ibat += Math.max(0, u * I) + Math.abs(I) * 0.06;
      }
      const Tm = mot.K * mot.I * mot.eta * mot.health * mot.derate;
      const sg = Math.sign(W.omega);
      const Tloss = sg * (0.004 * (1 + W.dmg * 3) + W.cAir * W.omega * W.omega);
      W.omega += (Tm - Tloss) / W.I * dt;
      if (!want && Math.abs(W.omega) < 3) W.omega = 0;
      W.angle += W.omega * dt;
      const axisW = B.dirWorld(W.axis);
      B.applyTorque(mul(axisW, -Tm));                  // spin-up kicks the chassis the other way
      // gyroscope: turning with a spinning weapon tilts the robot
      const L = mul(axisW, W.I * W.omega * 0.6), yawRate = v3(0, B.w.y, 0);
      let tg = cross(L, yawRate); const tl = len(tg); if (tl > 0.22) tg = mul(tg, 0.22 / tl);
      B.applyTorque(tg);
    }

    // battery
    const bat = this.bat;
    bat.I = this.powered ? Ibat : 0;
    const Rint = bat.R * (1 + bat.dmg * 4) * (bat.T < 15 ? 1.3 : 1);
    bat.soc = Math.max(0, bat.soc - bat.I * dt / bat.cap);
    bat.V = this.powered || bat.state === 'ok' ? Math.max(0, bat.cells * cellOCV(bat.soc) - bat.I * Rint) : 0;
    if (bat.soc <= 0.002 && bat.state === 'ok') { bat.state = 'dead'; this.log('flat', 'BATTERY FLAT', 'bad'); }
    bat.T += (bat.I * bat.I * Rint - (bat.T - AMB) * bat.G) / bat.C * dt;
    if (bat.T > 75) this.log('bathot', 'BATTERY HOT (' + Math.round(bat.T) + ' °C)', 'warn');
    if (bat.state === 'ok' && bat.T > 95) this.puncture('BATTERY OVERHEATED: VENTING');
    if (bat.state === 'venting') { bat.stateT -= dt; this.smoke = Math.max(this.smoke, 0.8); if (bat.stateT <= 0) { bat.state = 'fire'; this.fire = 1; this.log('fire', 'LIPO FIRE! POWER LOST', 'bad'); } }

    // motor heat
    for (const w of this.wheels) this.heatMotor(w.motor, dt, w.id + ' DRIVE MOTOR');
    if (W) this.heatMotor(W.motor, dt, 'WEAPON MOTOR', 0);
    // weapon wrecked?
    if (W && W.dmg >= 1 && !W.broken) { W.broken = true; this.log('wbroke', 'WEAPON BELT SNAPPED / BEARING GONE', 'bad'); }

    // visual smoke level
    let hot = 0; for (const w of this.wheels) hot = Math.max(hot, (w.motor.T - 110) / 50);
    if (W) hot = Math.max(hot, (W.motor.T - 120) / 50);
    this.smoke = Math.max(this.smoke * (1 - dt * 0.6), clamp(hot, 0, 1), bat.state === 'venting' ? 0.8 : 0);
    if (bat.state === 'fire') this.fire = 1;
  }

  heatMotor(mot, dt, name) {
    if (mot.dead) { mot.T += (-(mot.T - AMB) * mot.G) / mot.C * dt; return; }
    mot.heat(dt);
    if (mot.T > 110 && !mot.warned) { mot.warned = true; this.m.log(this, name + ' OVERHEATING', 'warn'); }
    if (mot.T < 90) mot.warned = false;
    if (mot.T > 165) { mot.dead = true; this.m.log(this, name + ' BURNED OUT', 'bad'); this.smoke = 1; }
  }

  puncture(why) {
    const bat = this.bat;
    if (bat.state !== 'ok') return;
    bat.state = 'venting'; bat.stateT = 1.8 + this.m.rand() * 1.5;
    this.log('punct', why, 'bad');
  }

  // ------------------------------------------------------------------ damage
  // E: energy in joules that goes into this robot at world point p
  damage(E, p, by) {
    if (E <= 0.05) return;
    const B = this.body, lp = B.toLocal(p);
    const hx = 0.08, hy = 0.022, hz = 0.07;
    const ax = Math.abs(lp.x) / hx, ay = Math.abs(lp.y) / hy, az = Math.abs(lp.z) / hz;
    let face;
    if (ax >= ay && ax >= az) face = lp.x > 0 ? 'front' : 'back';
    else if (az >= ay) face = lp.z > 0 ? 'right' : 'left';
    else face = (lp.y > 0) === !this.inverted ? 'top' : 'bottom';
    if (this.inverted && (face === 'top' || face === 'bottom')) face = face === 'top' ? 'bottom' : 'top';
    const arm = this.armor[face];
    let soak = 0;
    if (arm.on) {
      soak = Math.min(E * 0.5, arm.J);
      arm.J -= soak * 0.8 + E * 0.1;
      if (arm.J <= 0) { arm.on = false; arm.J = 0; this.m.log(this, face.toUpperCase() + ' ARMOR TORN OFF', 'bad'); this.m.debris(this, 'plate', face, p); }
    }
    const pass = E - soak;
    // exposed wheels take hits directly
    for (const w of this.wheels) {
      if (!w.on) continue;
      const dW = len(sub(lp, w.hub));
      if (dW < 0.045) {
        w.dmg += (E * 0.35 * (1 - dW / 0.045)) / 14;
        if (w.dmg >= 1) { w.on = false; this.m.log(this, w.id + ' WHEEL TORN OFF', 'bad'); this.m.debris(this, 'wheel', w.id, B.toWorld(w.hub)); }
      }
    }
    if (pass <= 0.05) return;
    // energy that gets through spreads to the parts near the hit (the frame takes a share)
    const parts = [];
    for (const w of this.wheels) parts.push({ k: 'motor', ref: w, pos: add(w.hub, v3(0, 0, -Math.sign(w.hub.z) * 0.018)), tough: 9 });
    parts.push({ k: 'battery', pos: this.parts.battery, tough: 15 });
    parts.push({ k: 'rx', pos: this.parts.rx, tough: 12 });
    if (this.weapon) parts.push({ k: 'weapon', pos: this.weapon.c, tough: 40 }, { k: 'wmotor', pos: this.parts.wmotor, tough: 24 });
    let sum = 0.45; const ws = parts.map((q) => { const d2 = len(sub(lp, q.pos)); const x = Math.exp(-(d2 * d2) / (0.07 * 0.07)); sum += x; return x; });
    parts.forEach((q, i) => {
      const dmg = pass * (ws[i] / sum) / q.tough;
      if (dmg < 0.002) return;
      if (q.k === 'motor') { const mo = q.ref.motor; mo.dmg += dmg; if (mo.dmg >= 1 && !mo.dead) { mo.dead = true; this.m.log(this, q.ref.id + ' DRIVE MOTOR SMASHED', 'bad'); } }
      else if (q.k === 'battery') {
        this.bat.dmg += dmg;
        if (this.bat.dmg > 0.35) this.log('batdmg', 'BATTERY DAMAGED: VOLTAGE SAGGING', 'warn');
        if (this.bat.dmg >= 0.85 || (this.bat.dmg > 0.45 && dmg > 0.3)) this.puncture('BATTERY PUNCTURED!');
      } else if (q.k === 'rx') { this.rx.dmg += dmg; if (this.rx.dmg >= 1 && !this.rx.dead) { this.rx.dead = true; this.m.log(this, 'RECEIVER DESTROYED: NO CONTROL', 'bad'); } }
      else if (q.k === 'weapon') this.weapon.dmg += dmg;
      else if (q.k === 'wmotor') { const mo = this.weapon.motor; mo.dmg += dmg; if (mo.dmg >= 1 && !mo.dead) { mo.dead = true; this.m.log(this, 'WEAPON MOTOR SMASHED', 'bad'); } }
    });
  }

  // ------------------------------------------------------------------ telemetry (HUD, network)
  telemetry() {
    const W = this.weapon, b = this.bat;
    return {
      V: +b.V.toFixed(2), soc: +b.soc.toFixed(3), I: +b.I.toFixed(1), bT: Math.round(b.T), bs: b.state, bd: +b.dmg.toFixed(2),
      m: this.wheels.map((w) => [Math.round(w.motor.T), w.motor.dead ? 2 : w.motor.dmg > 0.4 ? 1 : 0, w.on ? 1 : 0, +w.motor.I.toFixed(2)]),
      w: W ? [Math.round(Math.abs(W.omega) * 60 / (2 * Math.PI)), Math.round(W.motor.T), W.broken || W.motor.dead ? 2 : W.dmg > 0.4 || W.motor.dmg > 0.4 ? 1 : 0, W.on ? 1 : 0, Math.round(0.5 * W.I * W.omega * W.omega)] : null,
      rx: this.rx.dead ? 2 : this.rx.dmg > 0.35 ? 1 : 0,
      a: Object.fromEntries(Object.entries(this.armor).map(([k, a]) => [k, a.on ? +(a.J / a.max).toFixed(2) : -1])),
      c: +this.count.t.toFixed(1), inv: this.inverted ? 1 : 0, out: this.out ? 1 : 0,
    };
  }
}
