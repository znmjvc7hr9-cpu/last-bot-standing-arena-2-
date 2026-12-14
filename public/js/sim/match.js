// A fight: the arena, two robots, the rules. Runs the same in the browser (host / offline) and in Node (tests).
// state: 'intro' (3-2-1) -> 'fight' -> 'over'. Fixed physics step of 1/240 s.
import { v3, add, sub, mul, dot, cross, len, norm, clamp, rng, qaxis, qmul, yawOf, angWrap } from './math.js';
import { World, Body, boxInertia } from './physics.js';
import { Robot } from './robot.js';
import { ARENA, ARENAS, FIGHT_TIME, COUNT_OUT } from './designs.js';
import { Hazards } from './hazards.js';
const r4 = (x) => Math.round(x * 1e4) / 1e4, r3 = (x) => Math.round(x * 1e3) / 1e3;   // smaller snapshots for the network

export const DT = 1 / 240;

export class Match {
  // o: { robots: ['fang','thumper'], names: ['P1','BOT'], seed, intro: 3 }
  constructor(o = {}) {
    this.rand = rng(o.seed || 12345);
    this.world = new World();
    const A = ARENA.half;
    this.world.addPlane(v3(0, 1, 0), 0, 0.55, 0.05, 'floor');
    this.world.addPlane(v3(-1, 0, 0), -A, 0.35, 0.3, 'wall');
    this.world.addPlane(v3(1, 0, 0), -A, 0.35, 0.3, 'wall');
    this.world.addPlane(v3(0, 0, -1), -A, 0.35, 0.3, 'wall');
    this.world.addPlane(v3(0, 0, 1), -A, 0.35, 0.3, 'wall');
    this.world.addPlane(v3(0, -1, 0), -ARENA.roof, 0.3, 0.2, 'roof');
    this.arena = ARENAS[o.arena] ? o.arena : 'box';
    this.hz = new Hazards(this, ARENAS[this.arena]);
    const spawns = [{ x: -0.55, z: 0.0, yaw: 0 }, { x: 0.55, z: 0.0, yaw: Math.PI }];
    this.robots = (o.robots || ['fang', 'thumper']).map((k, i) => {
      const r = new Robot(this, i, k, spawns[i], i);
      r.label = (o.names && o.names[i]) || r.name;
      this.world.add(r.body);
      return r;
    });
    this.t = 0; this.fightT = 0; this.state = 'intro'; this.intro = o.intro ?? 3;
    this.timeLimit = o.timeLimit ?? FIGHT_TIME;
    this.logs = []; this.fx = []; this.debrisList = []; this.chips = [];
    this.cool = new Map();
    this.result = null;
    this.tick = 0;
  }
  get live() { return this.state === 'fight'; }
  log(robot, text, level = 'info') {
    const e = { t: +this.t.toFixed(2), r: robot ? robot.idx : -1, text, level };
    this.logs.push(e); if (this.logs.length > 400) this.logs.shift();
    this.fx.push({ k: 'log', ...e });
  }

  step() {
    const dt = DT;
    this.t += dt; this.tick++;
    if (this.state === 'intro' && this.t >= this.intro) { this.state = 'fight'; this.fx.push({ k: 'go' }); }
    if (this.state === 'fight') this.fightT += dt;
    for (const r of this.robots) r.pre(dt);
    const ev = this.world.step(dt);
    for (const e of ev) this.contact(e);
    this.hz.step(dt);
    // keep debris count sane
    if (this.debrisList.length > 26) { const d = this.debrisList.shift(); this.world.remove(d.body); }
    for (const d of this.debrisList) if (d.body.ghost && this.t > d.body.ghost) d.body.ghost = 0;
    if (this.tick % 12 === 0) this.rules(dt * 12);
  }

  // ------------------------------------------------------------------ contacts -> weapon hits, rams, wall slams
  cooled(key, t) { const last = this.cool.get(key) || -1; if (this.t - last < t) return false; this.cool.set(key, this.t); return true; }
  contact(e) {
    const A = e.a.owner, Bb = e.b, B = Bb && Bb.owner;
    // DOORSTOP's servo lifter pushing whatever lies on the wedge (A's points are on B's wedge)
    if (B && e.tagB === 'wedge' && B.lift && Math.abs(B.lift.omega) > 0.3) this.lifterPush(B, e);
    if (!A || e.a.kind !== 'robot') return;
    if (e.tagA === 'weapon' && A.weapon) {
      if (!Bb && e.tagB !== 'wall') return;                  // floor / roof scrapes are not hits
      if (Bb && Bb.kind !== 'robot') return;
      this.weaponHit(A, B, e);
      return;
    }
    const W = A.weapon;
    if (B && e.tagB === 'weapon') return;                    // handled from the other robot's side
    if (B && Bb.kind === 'robot' && e.vn > 0.7 && this.cooled('ram' + A.idx + B.idx, 0.25)) {
      const mEff = 1 / (1 / A.d.mass + 1 / B.d.mass), E = 0.5 * mEff * e.vn * e.vn * 0.5;
      const wedgeA = e.tagA === 'wedge', wedgeB = e.tagB === 'wedge';
      B.damage(E * (wedgeB ? 0.3 : 1), e.p, A); A.damage(E * (wedgeA ? 0.3 : 0.7), e.p, B);
      B.lastHitBy = { r: A, t: this.t };
      if (E > 0.3) { this.fx.push({ k: 'hit', p: e.p, n: e.n, E, kind: 'ram', t: B.idx, lp: lp3(B, e.p) }); A.stats.dealt += E * 0.5; }
    }
    // landing hard after a throw / flip: the floor hits as hard as a wall
    if (!B && e.tagB === 'floor' && e.vn > 1.2 && this.cooled('land' + A.idx, 0.35)) {
      const E = 0.5 * A.d.mass * e.vn * e.vn * 0.7;
      A.damage(E, e.p, null);
      this.fx.push({ k: 'hit', p: e.p, n: e.n, E, kind: 'land', t: A.idx, lp: lp3(A, e.p) });
      const last = A.lastHitBy; if (last && this.t - last.t < 2) last.r.stats.dealt += E;
    }
    if (!B && e.tagB === 'wall' && e.vn > 1.1 && this.cooled('wall' + A.idx, 0.3)) {
      const E = 0.5 * A.d.mass * e.vn * e.vn * 0.5;
      A.damage(E, e.p, null);
      this.fx.push({ k: 'hit', p: e.p, n: e.n, E, kind: 'wall', t: A.idx, lp: lp3(A, e.p) });
      const last = A.lastHitBy; if (last && this.t - last.t < 1.5) last.r.stats.dealt += E;
    }
    if (W) { /* noop: weapon contacts are only via its own shape */ }
  }

  lifterPush(L, e) {
    const body = L.body, other = e.a, w = L.d.wedge;
    const hinge = body.toWorld(v3(w.hinge[0], -w.hinge[1] * L.wedgeUp, 0));
    const wv = mul(body.dirWorld(v3(0, 0, L.wedgeUp)), L.lift.omega);
    const vs = add(body.pointVel(e.p), cross(wv, sub(e.p, hinge)));   // speed of the wedge surface at the contact
    const n = e.n, want = dot(vs, n), have = dot(other.pointVel(e.p), n);
    if (want - have <= 0) return;
    const lever = Math.max(0.02, len(sub(e.p, hinge)));
    const Jmax = (w.lift.torque / lever) * DT * 3;
    const J = Math.min(other.mass * (want - have) * 1.15, Jmax);
    other.applyImpulse(mul(n, J), e.p);
    body.applyImpulse(mul(n, -J), e.p);
    if (other.owner && other.kind === 'robot') { other.owner.lastHitBy = { r: L, t: this.t }; if (J > 0.05 && this.cooled('flipcredit' + L.idx, 0.4)) { L.stats.hits++; L.stats.dealt += 8; this.fx.push({ k: 'hit', p: e.p, n, E: 3, kind: 'flip', t: other.owner.idx, lp: lp3(other.owner, e.p) }); } }
  }

  weaponHit(A, B, e) {
    const W = A.weapon, AB = A.body;
    if (Math.abs(W.omega) < 60) return;
    if (!this.cooled('w' + A.idx + (B ? B.idx : 'w'), B ? 0.09 : 0.3)) return;
    const axis = AB.dirWorld(W.axis), ctr = AB.toWorld(W.c);
    let r = sub(e.p, ctr); r = sub(r, mul(axis, dot(r, axis)));
    if (len(r) < W.r * 0.45) return;                           // the hub area does not bite
    const tip = norm(mul(cross(axis, r), Math.sign(W.omega)));
    const into = mul(e.n, -1);                                 // from A into B
    let vClose = 0.15;
    if (B) vClose = Math.max(0.15, dot(sub(AB.pointVel(e.p), B.body.pointVel(e.p)), into));
    else vClose = Math.max(0.15, dot(AB.pointVel(e.p), into));
    const bite = vClose * 2 * Math.PI / (Math.abs(W.omega) * W.teeth);
    const k = clamp(0.3 + (bite / 0.005) * 0.5, 0.3, 0.85);  // tooth engagement: faster approach = deeper bite = bigger hit
    const Ew = 0.5 * W.I * W.omega * W.omega, Et = Ew * k;
    const mA = A.d.mass, mEff = B ? 1 / (1 / mA + 1 / B.d.mass) : mA;
    const J = Math.sqrt(2 * mEff * Et * (B ? 0.55 : 0.12));   // a steel wall soaks most of it: the robot bounces, it doesn't pinwheel
    // a hardened wedge deflects: most of the hit goes into throwing the wedge robot up and away, not into its insides
    const onWedge = B && e.tagB === 'wedge';
    let dir = B ? norm(add(mul(tip, 0.8), mul(into, 0.42))) : norm(add(mul(tip, 0.35), mul(into, 0.9)));   // off a wall: mostly bounced straight back
    if (onWedge) dir = norm(add(dir, v3(0, 0.45, 0)));
    if (B) B.body.applyImpulse(mul(dir, J), e.p);
    // the blade's reaction reaches our chassis through the axle (the twist goes into slowing the blade)
    // (off a wall it is treated as a straight bounce: full wall-hit spin made spinners undrivable)
    AB.applyImpulse(mul(dir, -J * (B ? 0.65 : 1)), B ? ctr : AB.pos);
    const Enew = Math.max(0, Ew - Et * 1.3);
    W.omega = Math.sign(W.omega) * Math.sqrt(2 * Enew / W.I);
    W.dmg += Et * (B ? 0.0012 : 0.0005);
    A.deform.weaponHit(Et);             // every hit wears the belt / bearings a little, wall hits less
    if (B) {
      B.damage(Et * (onWedge ? 0.15 : 0.6), e.p, A);
      if (onWedge) B.log('deflect', 'WEDGE DEFLECTED THE WEAPON', 'info');
      B.lastHitBy = { r: A, t: this.t };
      A.stats.dealt += Et; A.stats.hits++; A.stats.best = Math.max(A.stats.best, Et);
      if (Et > 25) this.log(A, 'BIG HIT: ' + Math.round(Et) + ' J', 'hit');
    }
    this.fx.push({ k: 'hit', p: e.p, n: dir, E: Et, kind: B ? 'weapon' : 'wallspin', t: B ? B.idx : A.idx, lp: lp3(B || A, e.p) });
  }

  debris(robot, kind, id, p) {
    const B = robot.body;
    let shapes, mass, I;
    if (kind === 'wheel') { shapes = [{ type: 'cyl', tag: 'debris', r: robot.d.wheelR, hh: robot.d.wheelW / 2, q: qaxis(v3(1, 0, 0), Math.PI / 2), mu: 0.8, e: 0.3 }]; mass = 0.02; I = v3(5e-6, 5e-6, 9e-6); }
    let start = p;
    let size = null;
    if (kind === 'bit') {
      const bt = robot.bits.find((x) => x.id === id);
      const h = bt.box ? v3(bt.box[0] / 2, bt.box[1] / 2, bt.box[2] / 2) : v3(bt.cyl[0], bt.cyl[1] / 2, bt.cyl[0]);
      shapes = [{ type: 'box', tag: 'debris', h, mu: 0.5, e: 0.3 }]; mass = 0.006; I = boxInertia(mass, h.x * 2, h.y * 2, h.z * 2);
      start = B.toWorld(bt.pos);
    } else if (kind === 'chunk') {
      // a shard of a shattered printed plate
      const f = facePlate(robot.d, id), fr = () => 0.35 + this.rand() * 0.3;
      size = [f.h[0] * 2 * (f.h[0] > 0.01 ? fr() : 1), f.h[1] * 2 * (f.h[1] > 0.01 ? fr() : 1), f.h[2] * 2 * (f.h[2] > 0.01 ? fr() : 1)];
      shapes = [{ type: 'box', tag: 'debris', h: v3(size[0] / 2, size[1] / 2, size[2] / 2), mu: 0.4, e: 0.25 }];
      mass = 0.008; I = boxInertia(mass, size[0], size[1], size[2]);
      start = B.toWorld(v3(f.c[0] + (this.rand() - 0.5) * f.h[0], f.c[1] + (this.rand() - 0.5) * f.h[1], f.c[2] + (this.rand() - 0.5) * f.h[2]));
    } else if (kind !== 'wheel') {
      // the very plate that came off: same size and place as on the robot (the renderer clones that mesh)
      const f = facePlate(robot.d, id);
      shapes = [{ type: 'box', tag: 'debris', h: v3(...f.h), mu: 0.4, e: 0.25 }];
      mass = 0.025; I = boxInertia(mass, f.h[0] * 2, f.h[1] * 2, f.h[2] * 2);
      start = B.toWorld(v3(...f.c));
    }
    const q = B.q;
    const d = new Body({ kind: 'debris', mass, inertia: I, pos: { ...start }, q, shapes, linDamp: 0.2, angDamp: 0.8 });
    const out = norm(v3(p.x - B.pos.x + 1e-4, 0, p.z - B.pos.z));
    d.v = add(B.v, add(mul(out, 1.6 + this.rand() * 1.2), v3((this.rand() - 0.5) * 0.6, 1.2 + this.rand() * 1.2, (this.rand() - 0.5) * 0.6)));
    d.pos = add(start, mul(out, 0.02)); d.pos.y = Math.max(d.pos.y, 0.04);
    d.ghost = this.t + 0.7;
    d.w = v3((this.rand() - 0.5) * 40, (this.rand() - 0.5) * 40, (this.rand() - 0.5) * 40);
    this.world.add(d);
    const rec = { id: d.id, kind, body: d, team: robot.idx, face: id, size };
    this.debrisList.push(rec);
    this.fx.push({ k: 'detach', r: robot.idx, kind, id });
  }

  // a small shard of printed plastic: flies off, lands, lies on the floor (robots drive through it); the oldest
  // ones are swept away so there are never more than 48
  chip(robot, face, p, size) {
    const B = robot.body, sz = [size * (0.8 + this.rand() * 0.8), Math.max(0.0015, size * 0.35), size * (0.6 + this.rand() * 0.8)];
    const h = v3(sz[0] / 2, sz[1] / 2, sz[2] / 2), mass = 0.0004;
    const d = new Body({ kind: 'debris', mass, inertia: boxInertia(mass, sz[0], sz[1], sz[2]), pos: { ...p }, q: B.q, shapes: [{ type: 'box', tag: 'debris', h, mu: 0.5, e: 0.3 }], linDamp: 0.3, angDamp: 0.6 });
    const out = norm(v3(p.x - B.pos.x + (this.rand() - 0.5) * 0.02, 0, p.z - B.pos.z + (this.rand() - 0.5) * 0.02));
    d.v = add(mul(B.v, 0.5), add(mul(out, 0.8 + this.rand() * 2.2), v3((this.rand() - 0.5) * 1.4, 0.6 + this.rand() * 1.8, (this.rand() - 0.5) * 1.4)));
    d.pos = add(p, mul(out, 0.012)); d.pos.y = Math.max(d.pos.y, 0.015);
    d.w = v3((this.rand() - 0.5) * 80, (this.rand() - 0.5) * 80, (this.rand() - 0.5) * 80);
    d.ghost = Infinity;                    // too light to matter to a robot
    this.world.add(d);
    this.chips.push({ id: d.id, kind: 'chip', body: d, team: robot.idx, face, size: sz });
    if (this.chips.length > 48) { const o = this.chips.shift(); this.world.remove(o.body); }
  }

  // ------------------------------------------------------------------ rules: 10-second count, time, judges
  rules(dt) {
    if (this.state !== 'fight') return;
    for (const r of this.robots) {
      if (r.pitted) continue;
      const B = r.body, c = r.count;
      if (!c.anchor) { c.anchor = { ...B.pos }; c.yaw = yawOf(B.q); }
      const moved = len(sub(B.pos, c.anchor)) > 0.05 || Math.abs(angWrap(yawOf(B.q) - c.yaw)) > 0.5;
      const driving = r.controllable && r.grounded && this.t - r.lastInputT < 0.6 && r.wheels.some((w) => w.on && !w.motor.dead && w.contact);
      // when did it lose the ability to drive for good? (the knockout replay starts from this, not from the count:
      // the count can pause while the wreck is pushed around)
      const canDrive = r.controllable && r.wheels.some((w) => w.on && !w.motor.dead);
      if (!canDrive) { if (r.lostAt == null) r.lostAt = this.t; } else r.lostAt = null;
      const o0 = this.robots[1 - r.idx], close = len(sub(o0.body.pos, B.pos)) < 0.24;
      if (close && r.controllable && this.t - r.lastInputT < 0.6) { c.t = Math.max(0, c.t - dt); c.anchor = { ...B.pos }; c.yaw = yawOf(B.q); }   // tangled up with the other robot (shoving, or beached on it): no count, the referee separates them
      else if (moved && driving) { c.t = 0; c.anchor = { ...B.pos }; c.yaw = yawOf(B.q); }
      else if (moved && !driving) { c.anchor = { ...B.pos }; c.yaw = yawOf(B.q); c.t += dt; }
      else c.t += dt;
      // aggression: moving towards the other robot
      const o = this.robots[1 - r.idx];
      if (driving) { const to = norm(sub(o.body.pos, B.pos)); if (dot(B.v, to) > 0.3) r.stats.aggr += dt; }
      if (c.t >= COUNT_OUT && !r.out) {
        r.out = true;
        r.outWhy = this.why(r);
        this.log(r, 'COUNTED OUT: ' + r.outWhy, 'bad');
      }
    }
    // referee: robots locked together for 8 s get separated
    const [ra, rb] = this.robots, gap = len(sub(ra.body.pos, rb.body.pos));
    const still = Math.hypot(ra.body.v.x, ra.body.v.z) < 0.08 && Math.hypot(rb.body.v.x, rb.body.v.z) < 0.08;
    this.lockT = gap < 0.26 && still ? (this.lockT || 0) + dt : 0;
    if (this.lockT > 8) {
      this.lockT = 0;
      const d = norm(v3(rb.body.pos.x - ra.body.pos.x, 0, rb.body.pos.z - ra.body.pos.z));
      ra.body.applyImpulse(mul(add(d, v3(0, 0.25, 0)), -0.9), ra.body.pos); rb.body.applyImpulse(mul(add(mul(d, -1), v3(0, 0.25, 0)), -0.9), rb.body.pos);
      this.log(null, 'REFEREE: ROBOTS SEPARATED', 'info');
    }
    const outs = this.robots.filter((r) => r.out);
    if (outs.length) return this.finish(outs.length === 2 ? -1 : 1 - outs[0].idx, 'ko', outs.length === 2 ? 'BOTH ROBOTS COUNTED OUT' : outs[0].label + ' COUNTED OUT — ' + outs[0].outWhy);
    if (this.fightT >= this.timeLimit) {
      const s = this.robots.map((r) => r.stats.dealt + r.stats.aggr * 1.5 + r.stats.hits * 0.5);
      const w = Math.abs(s[0] - s[1]) < 1 ? -1 : s[0] > s[1] ? 0 : 1;
      this.finish(w, 'judges', w < 0 ? 'JUDGES: DRAW' : 'JUDGES DECISION: ' + this.robots[w].label + ' (' + Math.round(Math.max(...s)) + ' : ' + Math.round(Math.min(...s)) + ')');
    }
  }
  why(r) {
    if (r.bat.state === 'fire') return 'LIPO FIRE';
    if (r.bat.state === 'dead' || r.bat.soc < 0.01) return 'BATTERY FLAT';
    if (r.rx.dead) return 'RECEIVER DESTROYED';
    if (!r.powered) return 'NO POWER';
    const live = r.wheels.filter((w) => w.on && !w.motor.dead);
    if (!live.length) return 'NO WORKING DRIVE';
    if (Math.abs(r.up.y) < 0.35) return 'STUCK ON ITS SIDE';
    if (!r.grounded) return 'BEACHED (WHEELS OFF THE FLOOR)';
    return 'NOT MOVING';
  }
  finish(winner, how, text) {
    if (this.state === 'over') return;
    this.state = 'over';
    const L = how === 'ko' && winner >= 0 ? this.robots[1 - winner] : null;
    const since = L ? (L.lostAt != null ? L.lostAt : this.t - L.count.t) : null;
    this.result = { winner, how, text, since: since != null ? +since.toFixed(2) : null, t: +this.fightT.toFixed(1), stats: this.robots.map((r) => ({ ...r.stats, dealt: Math.round(r.stats.dealt), best: Math.round(r.stats.best) })) };
    this.fx.push({ k: 'over', ...this.result });
  }

  // ------------------------------------------------------------------ state for the renderer / network
  view() {
    return {
      t: +this.t.toFixed(3), st: this.state, ft: +this.fightT.toFixed(2), tl: this.timeLimit, intro: this.intro, ar: this.arena, hz: this.hz.view(),
      r: this.robots.map((r) => {
        const B = r.body;
        return {
          k: r.key, n: r.label, p: [B.pos.x, B.pos.y, B.pos.z], q: [B.q.x, B.q.y, B.q.z, B.q.w],
          wa: r.wheels.map((w) => +w.angle.toFixed(3)), won: r.wheels.map((w) => (w.on ? 1 : 0)),
          wpa: r.weapon ? +r.weapon.angle.toFixed(3) : 0, wpw: r.weapon ? Math.round(r.weapon.omega) : 0,
          bits: r.bits.map((b) => (b.on ? 1 : 0)), wu: r.wedgeUp, wg: r.d.wedge ? +r.wedgeAng.toFixed(3) : 0, ar: Object.fromEntries(Object.entries(r.armor).map(([k, a]) => [k, a.on ? 1 : 0])),
          sm: +r.smoke.toFixed(2), fi: r.fire, tm: r.telemetry(), cmd: [+r.cmd.L.toFixed(2), +r.cmd.R.toFixed(2)],
        };
      }),
      d: this.debrisList.concat(this.chips).map((d) => ({ id: d.id, k: d.kind, tm: d.team, f: d.face, s: d.size, p: [r4(d.body.pos.x), r4(d.body.pos.y), r4(d.body.pos.z)], q: [r3(d.body.q.x), r3(d.body.q.y), r3(d.body.q.z), r3(d.body.q.w)] })),
      res: this.result,
    };
  }
  takeFx() { const f = this.fx; this.fx = []; return f; }
}

// where each armor face sits on a robot (body-local centre and half sizes). Matches models.js.
export function facePlate(d, face) {
  const core = d.shapes.find((s) => s.tag === 'chassis'), [cx] = core.c, [hx, hy, hz] = core.h;
  const rails = d.shapes.filter((s) => s.tag === 'rail');
  switch (face) {
    case 'top': return { c: [cx, hy - 0.0015, 0], h: [hx, 0.0015, hz] };
    case 'bottom': return { c: [cx, -hy + 0.0015, 0], h: [hx, 0.0015, hz] };
    case 'front': return { c: [cx + hx - 0.0024, 0, 0], h: [0.0024, hy - 0.003, hz] };
    case 'back': return { c: [cx - hx + 0.0024, 0, 0], h: [0.0024, hy - 0.003, hz] };
    default: {
      const s = face === 'left' ? -1 : 1;
      if (rails.length) { const r = rails[s < 0 ? 0 : 1]; return { c: r.c.slice(), h: [r.h[0], r.h[1], r.h[2] + 0.001] }; }
      return { c: [cx, 0, s * (hz - 0.0024)], h: [hx, hy - 0.003, 0.0024] };
    }
  }
}
// hit point in a robot's own frame (for the damage view)
function lp3(r, p) { const l = r.body.toLocal(p); return [+l.x.toFixed(4), +l.y.toFixed(4), +l.z.toFixed(4)]; }
function face2q(face) {
  switch (face) {
    case 'front': case 'back': return qaxis(v3(0, 0, 1), Math.PI / 2);
    case 'left': case 'right': return qaxis(v3(1, 0, 0), Math.PI / 2);
    default: return { x: 0, y: 0, z: 0, w: 1 };
  }
}
