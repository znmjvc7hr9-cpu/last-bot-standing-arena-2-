// One robot: physical body + drive (wheels, gearmotors) + weapon + battery + electronics + armor.
// No hit points. A robot stops when its parts stop: motors burn out, battery sags or catches fire,
// wheels get torn off, the receiver dies. Then the 10-second count (match.js) does the rest.
import { v3, add, sub, mul, dot, cross, len, norm, clamp, qaxis, qrot, angWrap } from './math.js';
import { Body, boxInertia } from './physics.js';
import { DESIGNS, BATTERY_2S_650 } from './designs.js';
import { Deform } from './deform.js';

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
    for (const s of this.body.shapes) if (s.tag === 'weapon' || s.tag === 'wedge') s.special = true;
    // body hull for robot-vs-robot contact: chassis, side rails and wheels as one solid box
    {
      let x0 = Infinity, x1 = -Infinity, z1 = 0, y1 = d.wheelR;
      for (const s of d.shapes) if (s.tag === 'chassis' || s.tag === 'rail') { x0 = Math.min(x0, s.c[0] - s.h[0]); x1 = Math.max(x1, s.c[0] + s.h[0]); z1 = Math.max(z1, Math.abs(s.c[2]) + s.h[2]); y1 = Math.max(y1, s.h[1]); }
      for (const w of d.wheels) { x0 = Math.min(x0, w.hub[0] - d.wheelR); x1 = Math.max(x1, w.hub[0] + d.wheelR); z1 = Math.max(z1, Math.abs(w.hub[2]) + d.wheelW / 2); }
      this.body.setHull(v3((x0 + x1) / 2, 0, 0), v3((x1 - x0) / 2, y1 - 0.002, z1));
    }
    this.wedgeUp = 1; this.sThr = 0; this.sTurn = 0;
    this.lift = { ang: 0, omega: 0, hold: 0, lastBtn: false, I: 0 };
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
      const w = d.weapon, V0 = 3.7 * ((d.battery || BATTERY_2S_650).cells);
      const K = V0 / w.wFree;
      const Tm = K * (0.04 * V0 / w.R) * w.eta;                   // motor torque left at 96 % of free speed (air drag + bearings)
      this.weapon = {
        type: w.type, c: V3(w.c), axis: V3(w.axis), r: w.r, I: w.I, teeth: w.teeth, omega: 0, angle: 0, on: false, dir: 1,
        dmg: 0, broken: false, cAir: Math.max(1e-12, (Tm - 0.004) / Math.pow(0.96 * w.wFree, 2)),
        motor: new Motor({ K, R: w.R, eta: w.eta, Ilim: w.Ilim, C: w.C, G: w.G }), wFree: w.wFree,
      };
    } else this.weapon = null;
    // battery
    const b = d.battery || BATTERY_2S_650;
    this.bat = { soc: 1, cap: b.ah * 3600, R: b.R, C: b.C, G: b.G, T: AMB, dmg: 0, I: 0, V: 4.2 * b.cells, state: 'ok', stateT: 0, cells: b.cells, maxA: b.maxA || 0 };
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
    this.deform = new Deform(this);
    this.bits = (d.bits || []).map((b) => ({ ...b, on: true, hp: b.J, pos: V3(b.c) }));
  }

  // hinged wedge: falls to the floor whichever way up the robot is
  setWedge(up) {
    this.wedgeUp = up;
    const s = this.shapeByTag('wedge')[0], w = this.d.wedge;
    const hx = w.hinge[0], hy = -w.hinge[1] * up, L = Math.hypot(w.tip[0] - hx, w.tip[1] - w.hinge[1]);
    const a = Math.atan2(-w.tip[1] * up - hy, w.tip[0] - hx) + (this.wBase || 0) + up * (this.lift ? this.lift.ang : 0);
    this.wedgeAng = a;
    // collision box is thicker than the 5 mm plate (so nothing tunnels through it while it lifts); the extra
    // thickness is on the underside and the wedge never props the robot on the floor (noPlanes)
    const th = 0.011, off = th - 0.0025, nx = -Math.sin(a) * up, ny = Math.cos(a) * up;
    s.c = v3(hx + Math.cos(a) * L / 2 - nx * off, hy + Math.sin(a) * L / 2 - ny * off, 0);
    s.q = qaxis(v3(0, 0, 1), a);
    s.h = v3(L / 2, th, s.h.z); s.noPlanes = true;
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
    // (radio glitches from damaged wiring are switched off for now; a destroyed receiver still means no control)
    if (rx.drop > 0) rx.drop -= dt;
    else if (rx.antennaCut && this.m.rand() < 0.004) rx.drop = 0.1 + this.m.rand() * 0.3;    // only a cut antenna wire glitches the radio
    const ctrl = this.controllable && this.m.live && rx.drop <= 0;
    // sticks are smoothed a little (keyboards are all-or-nothing)
    const tIn = ctrl ? clamp(inp.thr, -1, 1) : 0, rIn = ctrl ? clamp(inp.turn, -1, 1) : 0;
    this.sThr += clamp(tIn - this.sThr, -dt * 4, dt * 4);
    this.sTurn += clamp(rIn - this.sTurn, -dt * 7, dt * 7);
    let thr = this.sThr;
    const inv = this.inverted;
    if (inv) thr = -thr;                               // auto "invert controls", like a real transmitter switch
    // steering gyro (like the heading gyro in RC receivers): the stick asks for a turn RATE, the gyro mixes in
    // whatever left/right difference it takes — it also fights the kick when the weapon spins up
    const rate = -this.sTurn * this.d.yawMax;          // stick right = clockwise from above = negative yaw rate
    const err = B.w.y - rate;
    if (ctrl && this.grounded) this.gyroI = clamp((this.gyroI || 0) + err * dt * 1.5, -0.4, 0.4); else this.gyroI = 0;
    const turn = ctrl ? clamp(this.sTurn * 0.35 + err * 0.32 + this.gyroI, -1, 1) : 0;
    // ESC low-voltage cutoff: throttle back when the pack sags
    const lvc = clamp((this.bat.V - 2.8 * this.bat.cells) / (0.4 * this.bat.cells), 0, 1);
    let L = clamp(thr + turn, -1, 1) * lvc, R = clamp(thr - turn, -1, 1) * lvc;
    if (this.sigCut) L = R = 0;                       // drive ESC lost its signal: failsafe stops the wheels
    this.cmd = { L, R };
    // hinged wedge follows gravity; on DOORSTOP a servo lifts it: every press of the weapon button = one lift
    if (this.d.wedge) {
      const want = inv ? -1 : 1; if (want !== this.wedgeUp && Math.abs(this.up.y) > 0.3 && this.lift.ang < 0.05) this.setWedge(want);
      const lf = this.lift;
      if (ctrl && inp.weapon !== lf.lastBtn) { lf.lastBtn = inp.weapon; if (lf.ang < 0.1 && !this.deform.flipJam) lf.hold = 0.35; }
      if (!ctrl) lf.lastBtn = inp.weapon;
      lf.hold -= dt;
      const target = lf.hold > 0 && this.powered ? this.d.wedge.lift.max : 0;
      const step = clamp(target - lf.ang, -this.d.wedge.lift.speed * dt, this.d.wedge.lift.speed * dt);
      lf.omega = step / dt; lf.ang += step;
      // passive hinge: the wedge rests on the floor (it never sinks into it, and it follows bumps)
      const up = this.wedgeUp, w = this.d.wedge, a0 = Math.atan2(-w.tip[1] * up + w.hinge[1] * up, w.tip[0] - w.hinge[0]);
      const Lw = Math.hypot(w.tip[0] - w.hinge[0], w.tip[1] - w.hinge[1]);
      const H = B.toWorld(v3(w.hinge[0], -w.hinge[1] * up, 0)), fx = B.dirWorld(v3(1, 0, 0)), fy = B.dirWorld(v3(0, 1, 0));
      const A_ = Lw * fx.y, B_ = Lw * fy.y, C_ = 0.0025 - H.y, R_ = Math.hypot(A_, B_);
      let x = -0.25;                                     // droops to its stop when nothing holds it up
      if (R_ > 1e-6 && Math.abs(C_) <= R_) {
        const ph = Math.atan2(B_, A_), dA = Math.acos(C_ / R_);
        const s1 = ph + dA, s2 = ph - dA;
        const aS = Math.abs(angWrap(s1 - a0)) < Math.abs(angWrap(s2 - a0)) ? s1 : s2;
        x = clamp(up * angWrap(aS - a0), -0.25, 0.6);
      }
      const wb = up * x;
      if (Math.abs(step) > 1e-6 || Math.abs(wb - (this.wBase || 0)) > 0.002) { this.wBase = wb; this.setWedge(this.wedgeUp); }
      lf.I = Math.abs(lf.omega) > 0.1 ? 2.5 : 0;
    }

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
        w.omega += (wf - w.omega) * Math.min(1, dt * 10); if (w.jam) w.omega = 0;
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
        // a bent frame toes the wheels on that side in or out
        const Fr = this.deform.frame;
        const toe = this.deform.toe[w.side] + (Fr.wobble && Fr.wobbleSide === w.side ? Math.sin(this.m.t * 23 + w.hub.x * 90) * Fr.wobble : 0);
        const fwdW = toe ? add(mul(fwd, Math.cos(toe)), mul(cross(up, fwd), Math.sin(toe) * (w.side === 'L' ? 1 : -1))) : fwd;
        const fT = norm(sub(fwdW, mul(n, dot(fwdW, n)))), lat = cross(n, fT);
        let vc = B.pointVel(hit.p); if (other) vc = sub(vc, other.pointVel(hit.p));
        const vl = dot(vc, fT), vlat = dot(vc, lat);
        const wRoll = s * vl / w.r;
        let I = mot.dead ? 0 : (Vm - mot.K * wRoll) / mot.R;
        I = clamp(I, -mot.Imax, mot.Imax);
        let T = mot.K * I * mot.eta * h;
        // armor bent into the tyre: rubbing friction, or a jammed (locked) wheel
        if (w.rub > 0 && !w.jam) { const Tr = w.rub * 0.07; T = Math.abs(T) <= Tr && Math.abs(wRoll) < 1 ? 0 : T - Math.sign(wRoll || T) * Tr; }
        let Fd = s * T / w.r;
        if (w.jam) { I = mot.dead ? 0 : clamp(Vm / mot.R, -mot.Imax, mot.Imax); Fd = -clamp(vl * 40, -0.8 * Fn, 0.8 * Fn); }
        const mu = (this.d.mu || 0.95) * (1 - w.dmg * 0.4), lim = mu * Fn;
        w.omega = wRoll;
        if (!w.jam && Math.abs(Fd) > lim) {          // wheelspin: force limited by grip, motor spins to where its torque matches
          Fd = Math.sign(Fd) * lim * 0.88;
          const Ts = Math.abs(Fd) * w.r;
          I = Math.sign(I) * Math.min(Math.abs(I), Ts / Math.max(1e-6, mot.K * mot.eta * h));
          w.omega = mot.dead ? wRoll : (Vm - I * mot.R) / mot.K;
        }
        if (w.jam) { w.omega = 0; }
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

    // rounded side rails (like most real invertible robots): a robot can't rest on its side, it rolls flat
    if (Math.abs(up.y) < 0.6 && len(B.w) < 3 && Math.hypot(B.v.x, B.v.z) < 0.4) {
      const tgt = v3(0, up.y >= 0 ? 1 : -1, 0);
      const ax = cross(up, tgt), k = 0.16 * (1 - Math.abs(up.y) / 0.6) + 0.05;
      B.applyTorque(mul(norm(len(ax) > 1e-4 ? ax : B.dirWorld(v3(1, 0, 0))), k));
    }
    // weapon
    const W = this.weapon;
    if (W) {
      const mot = W.motor; mot.I = 0;
      if (W.type === 'drum') W.dir = inv ? -1 : 1;          // the drum always kicks up
      const want = ctrl && inp.weapon && !W.broken && !mot.dead && !this.wsigCut;
      if (!want) W.onT = 0;
      W.on = want;
      if (want) {
        const tgt = W.dir * W.wFree * 1.2;
        const u = clamp((tgt - W.omega) / (W.wFree * 0.15), -1, 1);
        let I = (u * V - mot.K * W.omega) / mot.R;
        // the ESC holds back so the pack doesn't sag below ~5.8 V (otherwise the receiver would brown out)
        const bat = this.bat, Rint = bat.R * (1 + bat.dmg * 4);
        const room = Math.max(0, (bat.cells * cellOCV(bat.soc) - 2.9 * bat.cells) / Rint - Ibat);
        W.onT = (W.onT || 0) + dt;
        const soft = clamp(0.35 + W.onT / 0.8, 0.35, 1);            // ESC soft start
        const lim = Math.min(mot.Ilim * lvc * soft, room);
        I = clamp(I, -lim, lim);
        mot.I = I;
        Ibat += Math.max(0, u * I) + Math.abs(I) * 0.06;
      }
      const Tm = mot.K * mot.I * mot.eta * mot.health * mot.derate;
      const sg = Math.sign(W.omega);
      const Tloss = sg * (0.004 * (1 + W.dmg * 3) + W.cAir * W.omega * W.omega + this.deform.weaponRub * 0.09);
      // bent blade: out of balance, shakes the robot and wears the bearings
      if (W.bend > 0.005 && Math.abs(W.omega) > 50) {
        const k = W.bend * Math.pow(W.omega / 1000, 2);
        B.applyTorque(v3((this.m.rand() - 0.5) * k * 0.5, 0, (this.m.rand() - 0.5) * k * 0.5));
        W.dmg += k * dt * 0.01;
      }
      W.omega += (Tm - Tloss) / W.I * dt;
      if (!want && Math.abs(W.omega) < 3) W.omega = 0;
      W.angle += W.omega * dt;
      const axisW = B.dirWorld(W.axis);
      B.applyTorque(mul(axisW, -Tm));                  // spin-up kicks the chassis the other way
      // gyroscope: turning with a spinning weapon tilts the robot
      const L = mul(axisW, W.I * W.omega * 0.3), yawRate = v3(0, B.w.y, 0);
      let tg = cross(L, yawRate); const tl = len(tg); if (tl > 0.1) tg = mul(tg, 0.1 / tl);
      B.applyTorque(tg);
    }

    if (this.d.wedge) Ibat += this.lift.I;
    // battery
    const bat = this.bat;
    bat.I = this.powered ? Ibat : 0;
    const Rint = bat.R * (1 + bat.dmg * 4) * (bat.T < 15 ? 1.3 : 1) * (bat.maxA && bat.I > bat.maxA ? 1 + (bat.I / bat.maxA - 1) * 2 : 1);   // pulled past its C rating, the pack sags and heats much more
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
    if (mot.T > (mot.Tburn || 165)) { mot.dead = true; this.m.log(this, name + ' BURNED OUT', 'bad'); this.smoke = 1; }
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
      // thick, strong plates stop most of a hit; thin ones let more through to the parts behind them
      const frac = clamp(0.3 + arm.max / 160, 0.35, 0.85) * (0.6 + 0.4 * arm.J / arm.max);
      soak = Math.min(E * frac, arm.J);
      arm.J -= soak * 0.8 + E * 0.1;
      // printed plastic chips on every hit: PLA a lot (it's the most brittle), TPU only on hard hits;
      // a hard hit on PLA tears a whole lump out of the plate
      const pm = this.d.panels && this.d.panels[face] && this.d.panels[face].mat;
      if (pm === 'pla') {
        const n = Math.min(6, 1 + Math.floor(E / 6 + this.m.rand() * 1.5));
        for (let k = 0; k < n; k++) this.m.chip(this, face, p, 0.003 + this.m.rand() * 0.007);
        if (E > 18 && arm.J > 0 && this.m.rand() < 0.35 + (E - 18) * 0.02) { this.m.debris(this, 'chunk', face, p); arm.J -= arm.max * 0.15; this.m.log(this, { top: 'TOP PLATE', bottom: 'BOTTOM PLATE', front: 'FRONT PLATE', back: 'BACK PLATE', left: 'LEFT SIDE ARMOR', right: 'RIGHT SIDE ARMOR' }[face] + ': A CHUNK RIPPED OUT', 'warn'); }
      } else if (pm === 'tpu' && E > 14) this.m.chip(this, face, p, 0.004 + this.m.rand() * 0.005);
      if (arm.J <= 0 && face === 'bottom') {
        // the electronics are bolted to the bottom plate: tearing it off rips them out with it
        for (const w of this.deform.wires) w.cut = true;
        this.rx.dead = true; this.bat.state = 'dead';
        this.m.log(this, 'ELECTRONICS RIPPED OUT WITH THE BOTTOM PLATE', 'bad');
      }
      if (arm.J <= 0) { arm.on = false; arm.J = 0; this.m.log(this, { top: 'TOP PLATE', bottom: 'BOTTOM PLATE', front: 'FRONT PLATE', back: 'BACK PLATE', left: 'LEFT SIDE ARMOR', right: 'RIGHT SIDE ARMOR' }[face] + ' TORN OFF', 'bad'); if (pm === 'pla') { if (face === 'bottom') this.m.debris(this, 'plate', face, p);   /* the bottom keeps the electronics bolted to it */
        for (let k = 0; k < (face === 'bottom' ? 2 : 3); k++) this.m.debris(this, 'chunk', face, p); for (let k = 0; k < 6; k++) this.m.chip(this, face, p, 0.004 + this.m.rand() * 0.008); } else this.m.debris(this, 'plate', face, p); }
    }
    this.deform.frameHit(face, lp, E);
    // small bolted-on bits near the hit snap off
    for (const bt of this.bits) {
      if (!bt.on) continue;
      const dd = len(sub(lp, bt.pos)), reach = 0.035 + (bt.box ? Math.max(...bt.box) / 2 : bt.cyl[1] / 2);
      if (dd > reach) continue;
      bt.hp -= E * (1 - dd / reach) * (bt.mat === 'pla' ? 1.3 : 0.8);
      if (bt.mat === 'pla' && E > 4) this.m.chip(this, face, B.toWorld(bt.pos), 0.003 + this.m.rand() * 0.004);
      if (bt.hp <= 0) { bt.on = false; this.m.log(this, bt.name + ' BROKE OFF', 'warn'); this.m.debris(this, 'bit', bt.id, B.toWorld(bt.pos)); }
    }
    // a hard landing or wall hit can shake loose bits anywhere
    if (E > 10) for (const bt of this.bits) if (bt.on && bt.mat === 'pla' && this.m.rand() < (E - 10) * 0.008) { bt.on = false; this.m.log(this, bt.name + ' BROKE OFF', 'warn'); this.m.debris(this, 'bit', bt.id, B.toWorld(bt.pos)); }
    if (soak > 0) this.deform.hit(face, lp, soak);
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
    for (const w of this.wheels) parts.push({ k: 'motor', ref: w, pos: add(w.hub, v3(0, 0, -Math.sign(w.hub.z) * 0.018)), tough: 10 });
    parts.push({ k: 'battery', pos: this.parts.battery, tough: 15 });
    parts.push({ k: 'rx', pos: this.parts.rx, tough: 12 });
    if (this.weapon) parts.push({ k: 'weapon', pos: this.weapon.c, tough: 40 }, { k: 'wmotor', pos: this.parts.wmotor, tough: 24 });
    let sum = 0.45; const ws = parts.map((q) => { const d2 = len(sub(lp, q.pos)); const x = Math.exp(-(d2 * d2) / (0.07 * 0.07)); sum += x; return x; });
    parts.forEach((q, i) => {
      const dmg = pass * (ws[i] / sum) / (q.tough * (this.d.innerTough || 1));      // innerTough: shock-mounted electronics, a stiff box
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
      m: this.wheels.map((w) => [Math.round(w.motor.T), w.motor.dead ? 2 : w.motor.dmg > 0.4 ? 1 : 0, w.on ? 1 : 0, +w.motor.I.toFixed(2), w.jam ? 2 : w.rub > 0 ? 1 : 0]),
      w: W ? [Math.round(Math.abs(W.omega) * 60 / (2 * Math.PI)), Math.round(W.motor.T), W.broken || W.motor.dead ? 2 : W.dmg > 0.4 || W.motor.dmg > 0.4 ? 1 : 0, W.on ? 1 : 0, Math.round(0.5 * W.I * W.omega * W.omega)] : null,
      fr: [+this.deform.frame.dmg.toFixed(2), this.deform.frame.cracks.length, +(Math.abs(this.deform.toe.L) + Math.abs(this.deform.toe.R)).toFixed(3)],
      rx: this.rx.dead ? 2 : this.rx.dmg > 0.35 || this.rx.antennaCut ? 1 : 0, wr: this.deform.weaponRub > 0 ? 1 : 0, wb: W ? +((W.bend || 0)).toFixed(3) : 0, fj: this.deform.flipJam ? 1 : 0, lf: this.d.wedge ? +(this.lift.ang / this.d.wedge.lift.max).toFixed(2) : null,
      a: Object.fromEntries(Object.entries(this.armor).map(([k, a]) => [k, a.on ? +(a.J / a.max).toFixed(2) : -1])),
      c: +this.count.t.toFixed(1), inv: this.inverted ? 1 : 0, out: this.out ? 1 : 0,
    };
  }
}
