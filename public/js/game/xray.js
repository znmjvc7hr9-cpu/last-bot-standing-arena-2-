// Damage view ("x-ray", like a hit-cam): a see-through hologram of each robot in a box under its telemetry panel.
// Armor faces and the parts inside are coloured by their state; when the robot is hit, the hologram turns so the
// hit side faces you, marks the spot and flashes whatever just broke. Rendered into a small viewport of the main
// canvas (scissor), so it costs one extra tiny render per robot.
import * as THREE from 'three';
import { DESIGNS } from '../sim/designs.js';
import { facePlate } from '../sim/match.js';

const C = { ok: 0x2ee6d6, warn: 0xffb02e, bad: 0xff3b3b, flash: 0xffffff };
const FACE_N = { top: [0, 1, 0], bottom: [0, -1, 0], front: [1, 0, 0], back: [-1, 0, 0], left: [0, 0, -1], right: [0, 0, 1] };
const mat = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide });
const lmat = (color, opacity) => new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });

function part(mesh, edgesOf = null) {
  const g = new THREE.Group(); g.add(mesh);
  const e = new THREE.LineSegments(new THREE.EdgesGeometry(edgesOf || mesh.geometry, 20), lmat(C.ok, 0.85));
  e.position.copy(mesh.position); e.quaternion.copy(mesh.quaternion); g.add(e);
  return { g, mesh, edges: e, level: 0, flash: 0, gone: false };
}

function build(key) {
  const d = DESIGNS[key], root = new THREE.Group(), P = { faces: {}, motors: [], wheels: [] };
  for (const f of Object.keys(FACE_N)) {
    const fp = facePlate(d, f);
    const m = new THREE.Mesh(new THREE.BoxGeometry(fp.h[0] * 2, fp.h[1] * 2, fp.h[2] * 2), mat(C.ok, 0.07));
    m.position.set(...fp.c); const p = part(m); root.add(p.g); P.faces[f] = p;
  }
  { // the frame: just its outline
    const core = d.shapes.find((x) => x.tag === 'chassis');
    const m = new THREE.Mesh(new THREE.BoxGeometry(core.h[0] * 2 - 0.006, core.h[1] * 2 - 0.006, core.h[2] * 2 - 0.006), mat(C.ok, 0.0));
    m.position.set(...core.c); P.frame = part(m); root.add(P.frame.g);
  }
  const box = (sx, sy, sz, pos) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat(C.ok, 0.35)); m.position.set(...pos); return m; };
  P.bat = part(box(0.032, 0.015, 0.046, d.parts.battery)); root.add(P.bat.g);
  P.rx = part(box(0.018, 0.008, 0.012, d.parts.rx)); root.add(P.rx.g);
  for (const w of d.wheels) {
    const s = Math.sign(w.hub[2]);
    const mm = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.024, 10), mat(C.ok, 0.35)); mm.rotation.x = Math.PI / 2; mm.position.set(w.hub[0], 0, w.hub[2] - s * 0.02);
    const mp = part(mm); root.add(mp.g); P.motors.push(mp);
    const wm = new THREE.Mesh(new THREE.TorusGeometry(d.wheelR - 0.003, 0.0025, 6, 24), mat(C.ok, 0.4)); wm.position.set(...w.hub);
    const wp = part(wm, new THREE.CylinderGeometry(d.wheelR, d.wheelR, d.wheelW, 16).rotateX(Math.PI / 2)); root.add(wp.g); P.wheels.push(wp);
  }
  if (d.weapon) {
    const W = d.weapon;
    const m = W.type === 'hspin' ? box(W.len, 0.006, 0.02, W.c) : new THREE.Mesh(new THREE.CylinderGeometry(W.r, W.r, W.width || 0.07, 18), mat(C.ok, 0.35));
    if (W.type !== 'hspin') { m.rotation.x = Math.PI / 2; m.position.set(...W.c); }
    P.weapon = part(m); root.add(P.weapon.g);
  } else if (d.wedge) {
    const w = d.wedge, L = Math.hypot(w.tip[0] - w.hinge[0], w.tip[1] - w.hinge[1]);
    const m = new THREE.Mesh(new THREE.BoxGeometry(L, 0.004, 0.12), mat(C.ok, 0.3));
    m.position.set((w.hinge[0] + w.tip[0]) / 2, -(w.hinge[1] + w.tip[1]) / 2, 0); m.rotation.z = Math.atan2(-(w.tip[1] - w.hinge[1]), w.tip[0] - w.hinge[0]);
    P.weapon = part(m); root.add(P.weapon.g);
  }
  // hit marker: a dot and a short ray coming in from outside
  const mk = new THREE.Group(); mk.visible = false;
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.006, 12, 8), mat(C.bad, 1)); mk.add(dot);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.008, 0.011, 24), mat(C.bad, 0.9)); mk.add(ring);
  const ray = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, 0.06, 6), mat(C.bad, 0.9)); ray.position.y = 0.03; mk.add(ray);
  root.add(mk); P.marker = { g: mk, ring, t: 0 };
  return { root, P, d };
}

export class Xray {
  constructor() { this.slots = []; }
  setRobots(list) {
    this.slots = list.map((x) => {
      const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.01, 5);
      cam.position.set(0, 0.2, 0.6); cam.lookAt(0, -0.005, 0);
      const b = build(x.k); scene.add(b.root);
      // faint floor grid under the hologram
      const grid = new THREE.GridHelper(0.3, 6, 0x2ee6d6, 0x2ee6d6); grid.material.transparent = true; grid.material.opacity = 0.12; grid.material.toneMapped = false; grid.position.y = -0.045; scene.add(grid);
      return { scene, cam, ...b, yaw: x.team ? Math.PI * 0.75 : Math.PI * 0.25, tilt: 0.25, hold: 0, q: new THREE.Quaternion(), tq: new THREE.Quaternion() };
    });
  }
  // a hit on robot i at local point lp: turn that side to the viewer, mark the spot
  hit(i, lp) {
    const S = this.slots[i]; if (!S || !lp) return;
    const h = facePlate(S.d, 'top').h, hx = 0.08, hz = 0.07, hy = Math.max(0.02, h[1] + 0.02);
    const ax = Math.abs(lp[0]) / hx, ay = Math.abs(lp[1]) / hy, az = Math.abs(lp[2]) / hz;
    let n;
    if (ax >= ay && ax >= az) n = [Math.sign(lp[0]), 0, 0]; else if (az >= ay) n = [0, 0, Math.sign(lp[2])]; else n = [0, Math.sign(lp[1]), 0];
    if (n[1] !== 0) { S.tilt = n[1] > 0 ? 1.0 : -0.9; }
    else { S.yaw = -Math.atan2(n[0], n[2]); S.tilt = 0.3; }
    S.hold = 2.8;
    const m = S.P.marker; m.g.visible = true; m.t = 2.8;
    m.g.position.set(...lp);
    m.g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...n));
  }
  update(view, dt) {
    this.t = (this.t || 0) + dt;
    view.r.forEach((s, i) => {
      const S = this.slots[i]; if (!S || !s.tm) return;
      const tm = s.tm, P = S.P;
      // states -> 0 ok, 1 warn, 2 bad, 3 gone
      // ok parts are faint, damaged ones clearly yellow, broken ones solid red and pulsing, torn-off ones a flashing red outline
      const pulse = 0.65 + 0.35 * Math.sin(this.t * 7);
      const set = (p, lvl) => {
        if (!p) return;
        if (lvl > p.level && p.level < 3) p.flash = 1.2;
        p.level = lvl;
        p.flash = Math.max(0, p.flash - dt);
        const col = new THREE.Color(lvl >= 2 ? C.bad : lvl === 1 ? C.warn : C.ok);
        if (p.flash > 0) col.lerp(new THREE.Color(C.flash), Math.abs(Math.sin(p.flash * 12)) * 0.8);
        p.mesh.material.color.copy(col); p.edges.material.color.copy(col);
        const base = (p.mesh.material.userData.base ??= p.mesh.material.opacity);
        const mo = lvl === 3 ? 0 : lvl === 2 ? Math.max(0.55, base * 3) * pulse : lvl === 1 ? Math.max(0.3, base * 2) : base * 0.6;
        p.mesh.material.opacity = Math.min(1, mo * (p.flash > 0 ? 1.8 : 1));
        p.edges.material.opacity = lvl === 3 ? 0.35 + 0.45 * pulse : lvl === 2 ? 1 : lvl === 1 ? 0.95 : 0.3;
        p.edges.material.linewidth = 1;
      };
      for (const f in P.faces) { const a = tm.a[f]; set(P.faces[f], a < 0 ? 3 : a < 0.35 ? 2 : a < 0.7 ? 1 : 0); }
      tm.m.forEach((m, k) => {
        set(P.motors[k], m[1] === 2 ? 2 : m[1] === 1 || m[0] > 110 ? 1 : 0);
        // a wheel whose motor is dead can't drive: show the wheel red too
        set(P.wheels[k], !m[2] ? 3 : m[4] === 2 || m[1] === 2 ? 2 : m[4] === 1 || m[1] === 1 ? 1 : 0);
      });
      set(P.bat, tm.bs !== 'ok' ? 2 : tm.bd > 0.35 || tm.bT > 70 ? 1 : 0);
      set(P.rx, tm.rx === 2 ? 2 : tm.rx === 1 ? 1 : 0);
      if (tm.fr) set(P.frame, tm.fr[1] >= 2 ? 2 : tm.fr[1] || tm.fr[2] > 0.02 ? 1 : 0);
      if (P.weapon) set(P.weapon, tm.w ? (tm.w[2] === 2 ? 2 : tm.w[2] === 1 || tm.wr || tm.wb > 0.02 ? 1 : 0) : tm.fj ? 2 : 0);
      // orientation: hold the hit view, then drift round slowly
      S.hold -= dt;
      if (S.hold <= 0) { S.yaw += dt * 0.35; S.tilt += (0.3 - S.tilt) * Math.min(1, dt * 1.5); }
      S.tq.setFromEuler(new THREE.Euler(S.tilt, S.yaw, 0, 'XYZ'));
      S.root.quaternion.slerp(S.tq, 1 - Math.exp(-dt * (S.hold > 0 ? 7 : 3)));
      const m = P.marker;
      if (m.t > 0) { m.t -= dt; const k = 1 + (2.8 - m.t) * 3 % 1.5; m.ring.scale.set(k, k, k); m.g.children.forEach((c) => (c.material.opacity = Math.min(1, m.t))); if (m.t <= 0) m.g.visible = false; }
    });
  }
  // rects: [{x, y, w, h}] in canvas CSS pixels (y from the top)
  render(R, rects, H) {
    if (!rects) return;
    const prevAuto = R.autoClear;
    R.autoClear = false; R.setScissorTest(true);
    rects.forEach((rc, i) => {
      const S = this.slots[i]; if (!S || !rc || rc.w < 20) return;
      const y = H - rc.y - rc.h;
      R.setViewport(rc.x, y, rc.w, rc.h); R.setScissor(rc.x, y, rc.w, rc.h);
      S.cam.aspect = rc.w / rc.h; S.cam.updateProjectionMatrix();
      R.clearDepth(); R.render(S.scene, S.cam);
    });
    R.setScissorTest(false); R.setViewport(0, 0, R.domElement.clientWidth, R.domElement.clientHeight); R.autoClear = prevAuto;
  }
}
