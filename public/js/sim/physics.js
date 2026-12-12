// Own rigid-body physics, made for small (0.1–0.3 m) combat robots. No DOM, no libraries.
// - Bodies are made of boxes and cylinders (local to the body; the body origin is its centre of mass).
// - Collision: every shape carries sample points (corners, edges, rims). A point of one body inside a
//   shape of another body (or behind a plane: floor, walls, ceiling) becomes a contact.
// - Contacts are solved with sequential impulses (normal + 2 friction directions), small fixed step (1/240 s).
// - Rays (for wheels) hit planes and boxes of other bodies.
// Each step also returns contact events (which shapes touched, how hard) for the game rules (weapon hits, damage).
import { v3, add, sub, mul, madd, dot, cross, len, norm, qmul, qrot, qinv, qnorm } from './math.js';

let BID = 1;

function boxPoints(h) {
  const pts = [], c = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) c.push(v3(sx * h.x, sy * h.y, sz * h.z));
  pts.push(...c);
  // edge samples
  const edges = [];
  for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) {
    const d = sub(c[j], c[i]), nz = (Math.abs(d.x) > 1e-9) + (Math.abs(d.y) > 1e-9) + (Math.abs(d.z) > 1e-9);
    if (nz === 1) edges.push([c[i], c[j]]);
  }
  for (const [a, b] of edges) {
    const n = Math.min(5, Math.ceil(len(sub(b, a)) / 0.022) - 1);
    for (let k = 1; k <= n; k++) pts.push(madd(a, sub(b, a), k / (n + 1)));
  }
  // centres of big faces (a robot lying flat on a sharp corner)
  for (const ax of ['x', 'y', 'z']) {
    const o = ax === 'x' ? ['y', 'z'] : ax === 'y' ? ['x', 'z'] : ['x', 'y'];
    if (h[o[0]] > 0.03 && h[o[1]] > 0.03) for (const s of [-1, 1]) { const p = v3(); p[ax] = s * h[ax]; pts.push(p); }
  }
  return pts;
}
function cylPoints(r, hh) {
  const pts = [], n = r > 0.05 ? 20 : 14;
  const ys = hh < 0.006 ? [0] : [-hh, hh];
  for (const y of ys) for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; pts.push(v3(Math.cos(a) * r, y, Math.sin(a) * r)); }
  return pts;
}

export class Body {
  // o: { mass, inertia:{x,y,z} (local, about COM), pos, q, shapes:[{type:'box',c,q,h}|{type:'cyl',c,q,r,hh}, tag, mu, e], kind }
  constructor(o) {
    this.id = BID++;
    this.kind = o.kind || 'body';          // 'robot' | 'debris' | 'static'
    this.mass = o.mass || 0;
    this.invMass = this.mass > 0 ? 1 / this.mass : 0;
    const I = o.inertia || v3(1, 1, 1);
    this.I = I;
    this.invI = this.mass > 0 ? v3(1 / I.x, 1 / I.y, 1 / I.z) : v3();
    this.pos = o.pos ? { ...o.pos } : v3();
    this.q = o.q ? { ...o.q } : { x: 0, y: 0, z: 0, w: 1 };
    this.v = v3(); this.w = v3();
    this.F = v3(); this.T = v3();
    this.linDamp = o.linDamp ?? 0.05;
    this.angDamp = o.angDamp ?? 0.4;
    this.owner = o.owner || null;
    this.shapes = [];
    for (const s of o.shapes || []) this.addShape(s);
  }
  addShape(s) {
    s.c = s.c || v3(); s.q = s.q || { x: 0, y: 0, z: 0, w: 1 };
    s.tag = s.tag || 'body';
    s.on = s.on !== false;
    this.shapes.push(s); this.rebuild();
    return s;
  }
  rebuild() {
    this.pts = []; let R = 0;
    for (const s of this.shapes) {
      if (!s.on) continue;
      const lp = s.type === 'box' ? boxPoints(s.h) : cylPoints(s.r, s.hh);
      for (const p of lp) { const bp = add(s.c, qrot(s.q, p)); this.pts.push({ p: bp, s }); R = Math.max(R, len(bp)); }
    }
    if (this.hull) for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) R = Math.max(R, len(v3(this.hull.c.x + sx * this.hull.h.x, this.hull.c.y + sy * this.hull.h.y, this.hull.c.z + sz * this.hull.h.z)));
    this.radius = R;
  }
  setHull(c, h) { this.hull = { c, h }; this.hullShape = { type: 'box', c, h, q: { x: 0, y: 0, z: 0, w: 1 }, tag: 'chassis', mu: 0.45, e: 0.15, on: true }; this.rebuild(); }
  invIw(v) { const l = qinv(this.q, v); return qrot(this.q, v3(l.x * this.invI.x, l.y * this.invI.y, l.z * this.invI.z)); }
  Iw(v) { const l = qinv(this.q, v); return qrot(this.q, v3(l.x * this.I.x, l.y * this.I.y, l.z * this.I.z)); }
  toWorld(p) { return add(this.pos, qrot(this.q, p)); }
  toLocal(p) { return qinv(this.q, sub(p, this.pos)); }
  dirWorld(d) { return qrot(this.q, d); }
  pointVel(p) { return add(this.v, cross(this.w, sub(p, this.pos))); }
  applyImpulse(J, p) {
    if (!this.invMass) return;
    this.v = madd(this.v, J, this.invMass);
    this.w = add(this.w, this.invIw(cross(sub(p, this.pos), J)));
  }
  applyForce(F, p) { this.F = add(this.F, F); if (p) this.T = add(this.T, cross(sub(p, this.pos), F)); }
  applyTorque(t) { this.T = add(this.T, t); }
}

// shape pose in world
function shapeWorld(b, s) { return { c: b.toWorld(s.c), q: qmul(b.q, s.q) }; }

// point p (world) against shape s of body b: returns {depth, n (world, out of shape)} or null
function pointInShape(p, b, s) {
  const sw = shapeWorld(b, s), l = qinv(sw.q, sub(p, sw.c));
  if (s.type === 'box') {
    const dx = s.h.x - Math.abs(l.x), dy = s.h.y - Math.abs(l.y), dz = s.h.z - Math.abs(l.z);
    if (dx <= 0 || dy <= 0 || dz <= 0) return null;
    let n, d;
    if (dx < dy && dx < dz) { n = v3(Math.sign(l.x) || 1, 0, 0); d = dx; }
    else if (dy < dz) { n = v3(0, Math.sign(l.y) || 1, 0); d = dy; }
    else { n = v3(0, 0, Math.sign(l.z) || 1); d = dz; }
    return { depth: d, n: qrot(sw.q, n) };
  }
  const rad = Math.hypot(l.x, l.z), dr = s.r - rad, dy = s.hh - Math.abs(l.y);
  if (dr <= 0 || dy <= 0) return null;
  if (dr < dy || s.hh < 0.006) return { depth: dr, n: qrot(sw.q, rad > 1e-6 ? v3(l.x / rad, 0, l.z / rad) : v3(1, 0, 0)) };
  return { depth: dy, n: qrot(sw.q, v3(0, Math.sign(l.y) || 1, 0)) };
}

// ray vs box shape: returns t or null
function rayBox(o, d, b, s, maxT) {
  const sw = shapeWorld(b, s), lo = qinv(sw.q, sub(o, sw.c)), ld = qinv(sw.q, d);
  let t0 = 0, t1 = maxT, nAx = null, nS = 0;
  for (const ax of ['x', 'y', 'z']) {
    if (Math.abs(ld[ax]) < 1e-9) { if (Math.abs(lo[ax]) > s.h[ax]) return null; continue; }
    let ta = (-s.h[ax] - lo[ax]) / ld[ax], tb = (s.h[ax] - lo[ax]) / ld[ax], sg = -1;
    if (ta > tb) { const t = ta; ta = tb; tb = t; sg = 1; }
    if (ta > t0) { t0 = ta; nAx = ax; nS = sg; }
    if (tb < t1) t1 = tb;
    if (t0 > t1) return null;
  }
  if (!nAx) return null;          // ray starts inside
  const n = v3(); n[nAx] = nS;
  return { t: t0, n: qrot(sw.q, n) };
}

export class World {
  constructor(o = {}) {
    this.g = o.g ?? -9.81;
    this.planes = [];             // {n, d, mu, e, tag}: inside where dot(n,p) >= d
    this.bodies = [];
    this.iters = o.iters || 10;
    this.events = [];
  }
  addPlane(n, d, mu = 0.4, e = 0.1, tag = 'floor') { this.planes.push({ n: norm(n), d, mu, e, tag }); }
  add(b) { this.bodies.push(b); return b; }
  remove(b) { this.bodies = this.bodies.filter((x) => x !== b); }

  raycast(o, d, maxT, ignore) {
    let best = null;
    for (const pl of this.planes) {
      const dn = dot(pl.n, d); if (dn >= -1e-6) continue;
      const t = (pl.d - dot(pl.n, o)) / dn;
      if (t >= 0 && t <= maxT && (!best || t < best.t)) best = { t, n: pl.n, body: null, tag: pl.tag };
    }
    for (const b of this.bodies) {
      if (b === ignore || b.kind === 'debris') continue;
      const toC = sub(b.pos, o), proj = dot(toC, d);
      if (proj < -b.radius || proj > maxT + b.radius) continue;
      if (len(sub(toC, mul(d, proj))) > b.radius) continue;
      for (const s of b.shapes) {
        if (!s.on || s.type !== 'box') continue;
        const h = rayBox(o, d, b, s, best ? best.t : maxT);
        if (h && (!best || h.t < best.t)) best = { t: h.t, n: h.n, body: b, tag: s.tag };
      }
    }
    if (best) best.p = madd(o, d, best.t);
    return best;
  }

  step(dt) {
    const bodies = this.bodies;
    // 1) forces -> velocities
    for (const b of bodies) {
      if (!b.invMass) continue;
      b.v = madd(b.v, b.F, b.invMass * dt); b.v.y += this.g * dt;
      b.w = add(b.w, mul(b.invIw(b.T), dt));
      b.v = mul(b.v, Math.max(0, 1 - b.linDamp * dt));
      b.w = mul(b.w, Math.max(0, 1 - b.angDamp * dt));
      // safety: never let the solver explode
      const sv = len(b.v); if (sv > 30) b.v = mul(b.v, 30 / sv);
      const sw = len(b.w); if (sw > 120) b.w = mul(b.w, 120 / sw);
      b.F = v3(); b.T = v3();
    }
    // 2) contacts
    const C = [];
    for (const b of bodies) {
      if (!b.invMass) continue;
      for (const pt of b.pts) {
        if (pt.s.noPlanes) continue;
        const p = b.toWorld(pt.p);
        for (const pl of this.planes) {
          const pen = pl.d - dot(pl.n, p);
          if (pen > 0) C.push(this.mk(b, null, p, pl.n, pen, Math.sqrt(pl.mu * (pt.s.mu ?? 0.5)), Math.max(pl.e, pt.s.e ?? 0), pt.s.tag, pl.tag));
        }
      }
    }
    for (let i = 0; i < bodies.length; i++) for (let j = 0; j < bodies.length; j++) {
      if (i === j) continue;
      const A = bodies[i], B = bodies[j];
      if (!A.invMass) continue;                                   // points of static bodies never move into things
      if (A.kind === 'debris' && B.kind === 'debris') continue;
      if (B.kind === 'debris') continue;                          // robots ignore debris shapes; debris points still hit robots
      if (A.ghost) continue;                                      // freshly torn-off parts fly clear first
      if (len(sub(A.pos, B.pos)) > A.radius + B.radius + 0.01) continue;
      // two robots: their bodies (chassis + wheels) collide as solid boxes (SAT, never tunnels or locks up);
      // sample points still handle weapons and wedges, which reach outside those boxes
      const hulls = A.hull && B.hull;
      if (hulls && i < j) this.hullContacts(A, B, C);
      for (const pt of A.pts) {
        const p = A.toWorld(pt.p);
        if (len(sub(p, B.pos)) > B.radius + 0.002) continue;
        let hit = null, hs = null;
        // a spinning weapon meets the other robot's whole body (wheels too), so it can't slip inside it
        const targets = hulls && pt.s.tag === 'weapon' ? [...B.shapes, B.hullShape] : B.shapes;
        for (const s of targets) {
          if (!s.on) continue;
          if (hulls && !pt.s.special && !s.special) continue;
          const h = pointInShape(p, B, s);
          if (h && (!hit || h.depth < hit.depth)) { hit = h; hs = s; }
        }
        if (hit) C.push(this.mk(A, B, p, hit.n, Math.min(hit.depth, 0.02), Math.sqrt((pt.s.mu ?? 0.5) * (hs.mu ?? 0.5)), Math.max(pt.s.e ?? 0.1, hs.e ?? 0.1), pt.s.tag, hs.tag));
      }
    }
    // 3) solve
    for (const c of C) this.prep(c, dt);
    for (let it = 0; it < this.iters; it++) for (const c of C) this.solve(c);
    // 4) integrate positions
    for (const b of bodies) {
      if (!b.invMass) continue;
      b.pos = madd(b.pos, b.v, dt);
      const w = b.w, q = b.q;
      const dq = qmul({ x: w.x, y: w.y, z: w.z, w: 0 }, q);
      b.q = qnorm({ x: q.x + dq.x * 0.5 * dt, y: q.y + dq.y * 0.5 * dt, z: q.z + dq.z * 0.5 * dt, w: q.w + dq.w * 0.5 * dt });
    }
    // 5) events, grouped by (a, b, tags)
    const ev = new Map();
    for (const c of C) {
      const k = c.a.id + ':' + (c.b ? c.b.id : 'p' + c.tagB) + ':' + c.tagA + ':' + c.tagB;
      let e = ev.get(k);
      if (!e) { e = { a: c.a, b: c.b, tagA: c.tagA, tagB: c.tagB, jn: 0, vn: 0, p: c.p, n: c.n, depth: 0 }; ev.set(k, e); }
      e.jn += c.jn;
      if (c.vn0 > e.vn) e.vn = c.vn0;
      if (c.depth > e.depth) { e.depth = c.depth; e.p = c.p; e.n = c.n; }
    }
    this.events = [...ev.values()];
    return this.events;
  }

  // separating-axis test between the hull boxes of two robots; adds up to 8 contacts sharing one normal
  hullContacts(A, B, C) {
    const box = (b) => {
      const c = b.toWorld(b.hull.c), ax = [b.dirWorld(v3(1, 0, 0)), b.dirWorld(v3(0, 1, 0)), b.dirWorld(v3(0, 0, 1))], h = [b.hull.h.x, b.hull.h.y, b.hull.h.z];
      const verts = [];
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) verts.push(add(c, add(add(mul(ax[0], sx * h[0]), mul(ax[1], sy * h[1])), mul(ax[2], sz * h[2]))));
      return { c, ax, h, verts };
    };
    const a = box(A), b = box(B), d = sub(a.c, b.c);
    const axes = [...a.ax, ...b.ax];
    for (const u of a.ax) for (const w of b.ax) { const x = cross(u, w), l = len(x); if (l > 1e-3) axes.push(mul(x, 1 / l)); }
    let best = null;
    for (let k = 0; k < axes.length; k++) {
      const L = axes[k];
      const rA = a.h[0] * Math.abs(dot(a.ax[0], L)) + a.h[1] * Math.abs(dot(a.ax[1], L)) + a.h[2] * Math.abs(dot(a.ax[2], L));
      const rB = b.h[0] * Math.abs(dot(b.ax[0], L)) + b.h[1] * Math.abs(dot(b.ax[1], L)) + b.h[2] * Math.abs(dot(b.ax[2], L));
      const o = rA + rB - Math.abs(dot(d, L));
      if (o <= 0) return;                                    // a separating axis: not touching
      let score = k < 6 ? o : o * 1.08 + 0.0005;              // prefer face axes (steadier)
      if (Math.abs(L.y) > 0.7) score *= 1.8;                  // and sideways pushes over stacking robots on top of each other
      if (!best || score < best.score) best = { n: dot(d, L) < 0 ? mul(L, -1) : L, o, score };
    }
    const n = best.n, depth = best.o;
    const inside = (p, q) => { const l = sub(p, q.c); return Math.abs(dot(l, q.ax[0])) <= q.h[0] + 1e-4 && Math.abs(dot(l, q.ax[1])) <= q.h[1] + 1e-4 && Math.abs(dot(l, q.ax[2])) <= q.h[2] + 1e-4; };
    const hiB = Math.max(...b.verts.map((v) => dot(v, n))), loA = Math.min(...a.verts.map((v) => dot(v, n)));
    const pts = [];
    for (const v of a.verts) if (inside(v, b)) pts.push({ p: v, d: Math.min(depth, hiB - dot(v, n)) });
    for (const v of b.verts) if (inside(v, a)) pts.push({ p: v, d: Math.min(depth, dot(v, n) - loA) });
    if (!pts.length) {                                       // edge against edge
      const sA = a.verts.reduce((m, v) => (dot(v, n) < dot(m, n) ? v : m)), sB = b.verts.reduce((m, v) => (dot(v, n) > dot(m, n) ? v : m));
      pts.push({ p: mul(add(sA, sB), 0.5), d: depth });
    }
    pts.sort((x, y) => y.d - x.d);
    for (const q of pts.slice(0, 4)) C.push(this.mk(A, B, q.p, n, Math.max(0, Math.min(q.d, 0.05)), 0.45, 0.15, 'chassis', 'chassis'));
  }

  mk(a, b, p, n, depth, mu, e, tagA, tagB) { return { a, b, p, n, depth, mu, e, tagA, tagB, jn: 0, jt1: 0, jt2: 0 }; }

  relVel(c) {
    let v = c.a.pointVel(c.p);
    if (c.b) v = sub(v, c.b.pointVel(c.p));
    return v;
  }
  kFor(c, dir) {
    let k = c.a.invMass + dot(cross(c.a.invIw(cross(c.ra, dir)), c.ra), dir);
    if (c.b && c.b.invMass) k += c.b.invMass + dot(cross(c.b.invIw(cross(c.rb, dir)), c.rb), dir);
    return k;
  }
  prep(c, dt) {
    c.ra = sub(c.p, c.a.pos);
    if (c.b) c.rb = sub(c.p, c.b.pos);
    const n = c.n;
    const t1 = norm(Math.abs(n.x) < 0.9 ? cross(n, v3(1, 0, 0)) : cross(n, v3(0, 1, 0)));
    c.t1 = t1; c.t2 = cross(n, t1);
    c.kn = 1 / this.kFor(c, n); c.k1 = 1 / this.kFor(c, c.t1); c.k2 = 1 / this.kFor(c, c.t2);
    const vn = dot(this.relVel(c), n);
    c.vn0 = -vn;
    const bounce = vn < -0.6 ? -c.e * vn : 0;
    c.target = Math.max(bounce, Math.min(0.6, 0.18 / dt * Math.max(0, c.depth - 0.0006)));
  }
  apply(c, J) {
    c.a.applyImpulse(J, c.p);
    if (c.b && c.b.invMass) c.b.applyImpulse(mul(J, -1), c.p);
  }
  solve(c) {
    let rv = this.relVel(c);
    const vn = dot(rv, c.n);
    let dj = (c.target - vn) * c.kn;
    const nj = Math.max(0, c.jn + dj); dj = nj - c.jn; c.jn = nj;
    if (dj) this.apply(c, mul(c.n, dj));
    if (c.jn <= 0) return;
    rv = this.relVel(c);
    const lim = c.mu * c.jn;
    let d1 = -dot(rv, c.t1) * c.k1, n1 = Math.max(-lim, Math.min(lim, c.jt1 + d1)); d1 = n1 - c.jt1; c.jt1 = n1;
    let d2 = -dot(rv, c.t2) * c.k2, n2 = Math.max(-lim, Math.min(lim, c.jt2 + d2)); d2 = n2 - c.jt2; c.jt2 = n2;
    if (d1 || d2) this.apply(c, add(mul(c.t1, d1), mul(c.t2, d2)));
  }
}

// inertia of a solid box with full sizes (not half) along x,y,z
export const boxInertia = (m, sx, sy, sz) => v3((m / 12) * (sy * sy + sz * sz), (m / 12) * (sx * sx + sz * sz), (m / 12) * (sx * sx + sy * sy));
