// 3D models of the three robots, built from primitives (no model files). Every armor face is its own mesh so it
// can be torn off; wheels and weapon are separate groups so they turn. Geometry follows the physics shapes in designs.js.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { DESIGNS } from '../sim/designs.js';

export const PAINT = [0xb81e1e, 0x1d4fb8];

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const rnd = (a, b) => a + Math.random() * (b - a);
// painted top plate: team colour, chipped paint, hazard band, the robot's name
function topTex(team, name, hgt = 384) {
  return canvasTex(512, hgt, (g, w, h) => {
    g.fillStyle = team ? '#1d4fb8' : '#b81e1e'; g.fillRect(0, 0, w, h);
    g.globalAlpha = 0.12; for (let i = 0; i < 1400; i++) { g.fillStyle = Math.random() < 0.5 ? '#000' : '#fff'; g.fillRect(rnd(0, w), rnd(0, h), rnd(1, 3), rnd(1, 3)); }
    g.globalAlpha = 1;
    // chips showing bare metal
    for (let i = 0; i < 40; i++) { g.fillStyle = '#9aa0a8'; g.beginPath(); const x = rnd(0, w), y = rnd(0, h); g.ellipse(x, y, rnd(2, 9), rnd(1, 5), rnd(0, 3), 0, 6.3); g.fill(); }
    g.globalAlpha = 0.5; g.strokeStyle = '#d8dce2'; for (let i = 0; i < 30; i++) { g.lineWidth = rnd(0.5, 1.5); g.beginPath(); const x = rnd(0, w), y = rnd(0, h); g.moveTo(x, y); g.lineTo(x + rnd(-60, 60), y + rnd(-20, 20)); g.stroke(); }
    g.globalAlpha = 1;
    // hazard band along the back edge
    g.save(); g.beginPath(); g.rect(0, h - 38, w, 38); g.clip(); g.fillStyle = '#111'; g.fillRect(0, h - 38, w, 38); g.fillStyle = '#d9b400';
    for (let i = -40; i < w + 40; i += 36) { g.beginPath(); g.moveTo(i, h); g.lineTo(i + 38, h - 38); g.lineTo(i + 56, h - 38); g.lineTo(i + 18, h); g.fill(); }
    g.restore();
    g.fillStyle = 'rgba(255,255,255,.88)'; g.font = '400 ' + Math.round(Math.min(92, 900 / Math.max(4, name.length))) + 'px Anton, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(name, w / 2, h / 2 - 14);
    g.font = '700 22px "Chakra Petch", sans-serif'; g.fillStyle = 'rgba(255,255,255,.6)'; g.fillText('LAST BOT STANDING · ' + (team ? 'BLUE' : 'RED'), w / 2, h / 2 + 52);
  });
}
const scuffCache = {};
function scuff() {
  if (scuffCache.t) return scuffCache.t;
  scuffCache.t = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, w, h);
    g.globalAlpha = 0.5; for (let i = 0; i < 300; i++) { g.strokeStyle = Math.random() < 0.6 ? '#fff' : '#444'; g.lineWidth = rnd(0.4, 1.2); g.beginPath(); const x = rnd(0, w), y = rnd(0, h); g.moveTo(x, y); g.lineTo(x + rnd(-40, 40), y + rnd(-10, 10)); g.stroke(); }
  });
  scuffCache.t.colorSpace = THREE.NoColorSpace;
  return scuffCache.t;
}

let hzT = null;
function hazardTex() {
  if (hzT) return hzT;
  hzT = canvasTex(128, 32, (g, w, h) => { g.fillStyle = '#111'; g.fillRect(0, 0, w, h); g.fillStyle = '#d9b400'; for (let i = -h; i < w + h; i += 24) { g.beginPath(); g.moveTo(i, h); g.lineTo(i + h, 0); g.lineTo(i + h + 12, 0); g.lineTo(i + 12, h); g.fill(); } });
  return hzT;
}
let layerT = null;
function layerTex() {      // 3D-print layer lines
  if (layerT) return layerT;
  layerT = canvasTex(64, 256, (g, w, h) => { g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 4) { g.fillStyle = y % 8 ? '#c4c4c4' : '#e6e6e6'; g.fillRect(0, y, w, 2); } });
  layerT.wrapS = layerT.wrapT = THREE.RepeatWrapping; layerT.repeat.set(2, 6);
  return layerT;
}
export function mats(team, name) {
  const sc = scuff();
  return {
    paint: new THREE.MeshStandardMaterial({ metalness: 0.25, roughness: 0.55 }),
    paintPlain: new THREE.MeshStandardMaterial({ color: PAINT[team], metalness: 0.2, roughness: 0.55 }),
    ti: new THREE.MeshStandardMaterial({ color: 0x8d939b, metalness: 0.9, roughness: 0.42, roughnessMap: sc }),
    alu: new THREE.MeshStandardMaterial({ color: 0xc4c9cf, metalness: 0.9, roughness: 0.36, roughnessMap: sc }),
    steel: new THREE.MeshStandardMaterial({ color: 0xb9bec5, metalness: 1, roughness: 0.28, roughnessMap: sc }),
    hardox: new THREE.MeshStandardMaterial({ color: 0x55595f, metalness: 0.95, roughness: 0.45, roughnessMap: sc }),
    dark: new THREE.MeshStandardMaterial({ color: 0x23262b, metalness: 0.6, roughness: 0.55 }),
    black: new THREE.MeshStandardMaterial({ color: 0x111214, metalness: 0.3, roughness: 0.6 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x151617, metalness: 0, roughness: 0.92 }),
    hub: new THREE.MeshStandardMaterial({ color: PAINT[team], metalness: 0.6, roughness: 0.35 }),
    inside: new THREE.MeshStandardMaterial({ color: 0x1f3b26, metalness: 0.2, roughness: 0.7 }),
    copper: new THREE.MeshStandardMaterial({ color: 0xb87333, metalness: 1, roughness: 0.35 }),
    yellow: new THREE.MeshStandardMaterial({ color: 0xc9a800, metalness: 0.2, roughness: 0.6 }),
    led: new THREE.MeshBasicMaterial({ color: 0x33ff88 }),
    printed: new THREE.MeshStandardMaterial({ color: team ? 0x3d74e0 : 0xe0453a, map: layerTex(), metalness: 0, roughness: 0.78 }),
    tpu: new THREE.MeshStandardMaterial({ color: 0x1b1c1f, map: layerTex(), metalness: 0, roughness: 0.9 }),
    hazard: new THREE.MeshStandardMaterial({ map: hazardTex(), metalness: 0.5, roughness: 0.5 }),
    blur: new THREE.MeshBasicMaterial({ color: 0x9aa0a8, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
  };
}
export const box = (sx, sy, sz, mat, x = 0, y = 0, z = 0, r = 0.0025) => {
  const m = new THREE.Mesh(r ? new RoundedBoxGeometry(sx, sy, sz, 2, Math.min(r, sx / 2.1, sy / 2.1, sz / 2.1)) : new THREE.BoxGeometry(sx, sy, sz), mat);
  m.position.set(x, y, z); return m;
};
// armor plate: a box with enough vertices to be dented (see render.js 'dent')
export const plate = (sx, sy, sz, mat, x = 0, y = 0, z = 0) => {
  const sg = (v) => Math.max(1, Math.min(18, Math.round(v / 0.005)));
  const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz, sg(sx), sg(sy), sg(sz)), mat);
  m.position.set(x, y, z); m.userData.deform = true; return m;
};
const cyl = (r, h, mat, seg = 20) => new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat);
// a row of screw heads on a plate (parent-local coordinates)
function screws(parent, M, pts, up = 1) {
  const geo = new THREE.CylinderGeometry(0.0022, 0.0022, 0.0012, 8);
  for (const [x, y, z] of pts) { const s = new THREE.Mesh(geo, M.dark); s.position.set(x, y + up * 0.0006, z); if (up < 0) s.rotation.x = Math.PI; parent.add(s); }
}
function plateScrews(w, d, inset = 0.006) {
  const out = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.push([sx * (w / 2 - inset), 0, sz * (d / 2 - inset)]);
  out.push([0, 0, d / 2 - inset], [0, 0, -d / 2 + inset]);
  return out;
}

export function makeWheel(d, M) {
  const g = new THREE.Group(), R = d.wheelR, W = d.wheelW;
  const tyre = new THREE.Mesh(new THREE.TorusGeometry(R - W * 0.28, W * 0.32, 10, 30), M.rubber); tyre.scale.z = 1.5; g.add(tyre);
  const core = cyl(R - W * 0.25, W * 0.92, M.rubber, 30); core.rotation.x = Math.PI / 2; g.add(core);
  const hub = cyl(R * 0.52, W * 0.98, M.hub, 6); hub.rotation.x = Math.PI / 2; g.add(hub);
  const cap = cyl(R * 0.18, W * 1.04, M.steel, 10); cap.rotation.x = Math.PI / 2; g.add(cap);
  for (let i = 0; i < 18; i++) { const b = box(0.0025, 0.004, W * 0.9, M.rubber, 0, 0, 0, 0); const a = (i / 18) * Math.PI * 2; b.position.set(Math.cos(a) * (R - 0.0022), Math.sin(a) * (R - 0.0022), 0); b.rotation.z = a; g.add(b); }
  return g;
}

export function buildRobot(key, team) {
  const d = DESIGNS[key], M = mats(team, d.name), g = new THREE.Group(), parts = { wheels: [], armor: {}, M, bitList: [] };
  // printed robots: each plate in its own plastic
  const pm = (face, dflt) => { const m = d.panels && d.panels[face] && d.panels[face].mat; return m === 'pla' ? M.printed : m === 'tpu' ? M.tpu : dflt; };
  if (d.style === 'printed' || (d.panels && ['pla', 'tpu'].includes(d.panels.top.mat))) { M.paintPlain.color.setHex(team ? 0x3d74e0 : 0xe0453a); M.paintPlain.map = layerTex(); M.paintPlain.roughness = 0.78; M.paintPlain.metalness = 0; }
  const core = d.shapes.find((s) => s.tag === 'chassis');
  const [cx] = core.c, [hx, hy, hz] = core.h, t = 0.003;
  // insides, seen when armor comes off. Bright, clearly "not a lid": yellow LiPo, green boards, red/black wires
  const ins = new THREE.Group(); g.add(ins); parts.inside = ins;   // everything inside sits on the bottom plate and leaves with it
  const bright = (c, r = 0.5) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: 0.1 });
  const floorY = -hy + 0.004;
  ins.add(box(hx * 2 - 0.01, 0.0015, hz * 2 - 0.01, M.black, cx, floorY, 0, 0));                  // dark frame floor
  const red = bright(0xff2020, 0.4), blk = bright(0x0a0a0a, 0.4);
  if (d.interior) {
    // garage robot: the parts sit where the builder put them, the wires run where they were routed
    const I = d.interior, bi = I.battery;
    const pack = box(bi.s[0], 0.015, bi.s[1], bright(0xffc400, 0.45), bi.p[0], floorY + 0.0085, bi.p[1], 0.003); ins.add(pack);
    pack.add(box(bi.s[0] + 0.001, 0.0155, Math.min(bi.s[0], bi.s[1]) * 0.25, bright(0x111111), 0, 0, 0, 0.002));
    for (const k of ['esc', 'wesc']) if (I[k]) { const e = I[k], bd = box(e.s[0], 0.003, e.s[1], bright(k === 'esc' ? 0x18a84a : 0x1f6fd6, 0.6), e.p[0], floorY + 0.004, e.p[1], 0); ins.add(bd); for (let q = 0; q < 3; q++) bd.add(box(0.004, 0.002, 0.004, M.black, (q - 1) * e.s[0] * 0.28, 0.002, 0, 0)); }
    ins.add(box(I.rx.s[0], 0.008, I.rx.s[1], bright(0x222222), I.rx.p[0], floorY + 0.005, I.rx.p[1], 0.001));
    const col = { power: [red, blk], motor: [bright(0x2a7fff, 0.4), bright(0xffd400, 0.4)], signal: [bright(0xf2f2f2, 0.5)], antenna: [bright(0xff7a00, 0.4)] };
    const tube = (pts, m, y, r) => { const c = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(q[0], y, q[1])), false, 'catmullrom', 0.2); ins.add(new THREE.Mesh(new THREE.TubeGeometry(c, Math.max(6, pts.length * 8), r, 5, false), m)); };
    for (const w of d.wiring || []) {
      const ms = col[w.kind] || [red], y = floorY + (w.kind === 'antenna' ? 0.011 : w.kind === 'signal' ? 0.014 : 0.017);
      ms.forEach((m, j) => tube(w.pts.map((q) => [q[0], q[1] + (j - (ms.length - 1) / 2) * 0.0026]), m, y, w.kind === 'power' ? 0.0013 : w.kind === 'motor' ? 0.001 : 0.0006));
    }
  } else {
    const bp = d.parts.battery;
    const pack = box(0.032, 0.015, 0.046, bright(0xffc400, 0.45), bp[0], floorY + 0.0085, 0, 0.003); ins.add(pack);   // LiPo in yellow wrap
    pack.add(box(0.033, 0.0155, 0.01, bright(0x111111), 0, 0, 0.012, 0.002));                         // label band
    // two ESC boards and the receiver
    for (const s of [-1, 1]) {
      const b = box(0.026, 0.003, 0.02, bright(0x18a84a, 0.6), cx + 0.012, floorY + 0.004, s * 0.018, 0); ins.add(b);
      for (let k = 0; k < 3; k++) b.add(box(0.004, 0.002, 0.004, M.black, -0.008 + k * 0.007, 0.002, 0, 0));
    }
    const rxp = d.parts.rx; ins.add(box(0.018, 0.008, 0.012, bright(0x222222), rxp[0], floorY + 0.005, rxp[2], 0.001));
    const ant = cyl(0.0007, 0.05, bright(0xff7a00), 6); ant.rotation.z = Math.PI / 2; ant.position.set(rxp[0] - 0.02, floorY + 0.01, rxp[2]); ins.add(ant);
    // wire runs from the pack to the boards
    for (const [i, m] of [[0, red], [1, blk], [2, red], [3, blk]]) { const w = cyl(0.0014, hx * 1.3, m, 6); w.rotation.z = Math.PI / 2; w.position.set(cx, floorY + 0.016, -0.009 + i * 0.006); ins.add(w); }
  }
  // top plate (painted, with the name), bottom plate, front/back plates
  const top = plate(hx * 2, t, hz * 2, M.paintPlain, cx, hy - t / 2, 0);
  // painted face: a decal, text along the robot (reads upright on the TV camera when the robot faces right)
  M.paint.map = topTex(team, d.name, Math.round(512 * hz / hx));
  const decal = new THREE.Mesh(new THREE.PlaneGeometry(hx * 2 - 0.004, hz * 2 - 0.004, 24, 18), M.paint); decal.userData.deform = true;
  decal.rotation.x = -Math.PI / 2; decal.position.y = t / 2 + 0.0002; top.add(decal);
  screws(top, M, plateScrews(hx * 2, hz * 2).map(([x, , z]) => [x, t / 2, z]));
  // power switch + LED
  const sw = cyl(0.004, 0.003, M.black, 12); sw.position.set(-hx * 0.6, t / 2 + 0.001, hz * 0.6); top.add(sw);
  const led = cyl(0.0018, 0.002, M.led, 8); led.position.set(-hx * 0.6 + 0.009, t / 2 + 0.001, hz * 0.6); top.add(led); parts.led = led;
  parts.armor.top = top;
  parts.armor.bottom = plate(hx * 2, t, hz * 2, pm('bottom', M.ti), cx, -hy + t / 2, 0);
  screws(parts.armor.bottom, M, plateScrews(hx * 2, hz * 2).map(([x, , z]) => [x, -t / 2, z]), -1);
  parts.armor.back = plate(t * 1.6, hy * 2 - t * 2, hz * 2, pm('back', M.alu), cx - hx + t * 0.8, 0, 0);
  parts.armor.front = plate(t * 1.6, hy * 2 - t * 2, hz * 2, pm('front', M.hazard), cx + hx - t * 0.8, 0, 0);   // yellow-black front plate: easy to see when it's gone
  const rails = d.shapes.filter((s) => s.tag === 'rail');
  if (rails.length) {
    for (const [i, side] of [[0, 'left'], [1, 'right']]) {
      const r = rails[i], grp = new THREE.Group(); grp.position.set(r.c[0], 0, r.c[2]);
      const L = r.h[0] * 2, H = r.h[1] * 2, T = r.h[2] * 2 + 0.002;
      grp.add(plate(L, H, T, pm(side, M.ti), 0, 0, 0));
      // chamfered nose
      const nose = box(0.018, H * 0.9, T, M.ti, L / 2 + 0.006, 0, 0, 0.001); nose.rotation.y = (r.c[2] < 0 ? 1 : -1) * 0.5; grp.add(nose);
      screws(grp, M, [[-L / 3, H / 2, 0], [0, H / 2, 0], [L / 3, H / 2, 0]]);
      parts.armor[side] = grp;
    }
  } else {
    parts.armor.left = plate(hx * 2, hy * 2 - t * 2, t * 1.6, pm('left', M.ti), cx, 0, -hz + t * 0.8);
    parts.armor.right = plate(hx * 2, hy * 2 - t * 2, t * 1.6, pm('right', M.ti), cx, 0, hz - t * 0.8);
    // wheel arches so the tyres show
    for (const s of [-1, 1]) for (const w of d.wheels) if (Math.sign(w.hub[2]) === s) { const a = box(d.wheelR * 2.2, 0.004, 0.012, M.black, w.hub[0] - cx, 0.0005, s * (hz - 0.004), 0.001); top.add(a); }   // part of the lid
  }
  for (const k in parts.armor) g.add(parts.armor[k]);
  // drive: wheels + visible gearmotor cans
  for (const w of d.wheels) {
    const wh = makeWheel(d, M); wh.position.set(...w.hub); g.add(wh); parts.wheels.push(wh);
    const can = cyl(0.006, 0.024, M.steel, 12); can.rotation.x = Math.PI / 2; can.position.set(w.hub[0], 0, w.hub[2] - Math.sign(w.hub[2]) * 0.02); ins.add(can);
  }
  // weapon
  if (d.weapon && d.weapon.type === 'hspin') {
    const W = d.weapon, wg = new THREE.Group(); wg.position.set(...W.c);
    const bar = new THREE.Group(); wg.add(bar); parts.bar = bar;
    // tapered bar: thick middle, beveled impactors at the tips
    bar.add(box(W.len * 0.62, 0.008, 0.026, M.steel, 0, 0, 0, 0.002));
    for (const s of [-1, 1]) {
      const arm = box(W.len * 0.22, 0.007, 0.02, M.steel, s * W.len * 0.36, 0, 0, 0.0015); bar.add(arm);
      const tooth = box(0.018, 0.0085, 0.03, M.hardox, s * (W.len / 2 - 0.009), 0, s * 0.005, 0.001); tooth.rotation.y = s * 0.35; bar.add(tooth);
    }
    const bell = cyl(0.014, 0.012, M.dark, 20); bell.position.y = 0.011; wg.add(bell);
    for (let i = 0; i < 6; i++) { const b = cyl(0.0018, 0.003, M.steel, 6); const a = i / 6 * Math.PI * 2; b.position.set(Math.cos(a) * 0.009, 0.006, Math.sin(a) * 0.009); wg.add(b); }
    const disc = new THREE.Mesh(new THREE.RingGeometry(W.r * 0.55, W.r, 48), M.blur); disc.rotation.x = -Math.PI / 2;
    const holder = new THREE.Group(); holder.position.set(...W.c); holder.add(disc);
    g.add(wg, holder);
    // axle bosses belong to the top and bottom plates (they leave with them)
    for (const [s, plate] of [[1, top], [-1, parts.armor.bottom]]) { const b = box(0.032, 0.005, 0.034, M.alu, W.c[0] - 0.01 - cx, s * 0.0005, 0, 0.002); plate.add(b); }
    parts.weapon = wg; parts.blur = disc;
  } else if (d.weapon && d.weapon.type === 'drum') {
    const W = d.weapon, wg = new THREE.Group(); wg.position.set(...W.c);
    const drum = cyl(W.r * 0.88, W.width, M.steel, 28); drum.rotation.x = Math.PI / 2; wg.add(drum);
    for (let k = -2; k <= 2; k++) { const ring = cyl(W.r * 0.9, 0.002, M.alu, 28); ring.rotation.x = Math.PI / 2; ring.position.z = k * W.width * 0.2; wg.add(ring); }
    for (const a of [0, Math.PI]) {
      const tooth = new THREE.Group(); tooth.rotation.z = a; wg.add(tooth);
      const tb = box(0.012, 0.011, W.width * 0.8, M.hardox, W.r * 0.9, 0, 0, 0.001); tooth.add(tb);
      const edge = box(0.006, 0.004, W.width * 0.8, M.steel, W.r * 0.98, 0.004, 0, 0); tooth.add(edge);
    }
    const ghost = new THREE.Mesh(new THREE.CylinderGeometry(W.r, W.r, W.width * 0.84, 32, 1, true), M.blur); ghost.rotation.x = Math.PI / 2;
    const holder = new THREE.Group(); holder.position.set(...W.c); holder.add(ghost);
    g.add(wg, holder);
    // forks holding the drum, belt to the motor
    for (const s of [-1, 1]) { const f = box(0.056, 0.028, 0.005, M.alu, W.c[0] - 0.024, 0, s * (W.width / 2 + 0.004), 0.002); g.add(f); screws(f, M, [[-0.018, 0.014, 0], [0.012, 0.014, 0]]); }
    const belt = box(0.06, 0.004, 0.008, M.black, W.c[0] - 0.03, 0, W.width / 2 - 0.006, 0.001); g.add(belt);
    parts.weapon = wg; parts.blur = ghost;
  }
  if (d.wedge) {
    const w = d.wedge, wg = new THREE.Group();
    const L = Math.hypot(w.tip[0] - w.hinge[0], w.tip[1] - w.hinge[1]);
    const plate = box(L, 0.004, hz * 2, M.hardox, L / 2, 0, 0, 0.001); wg.add(plate);
    const edge = box(0.01, 0.0045, hz * 2, M.yellow, L - 0.005, 0.0002, 0, 0); wg.add(edge);
    for (const z of [-hz * 0.7, 0, hz * 0.7]) { const k = cyl(0.0045, 0.016, M.steel, 12); k.rotation.x = Math.PI / 2; k.position.z = z; wg.add(k); }
    screws(plate, M, [[L * 0.3, 0.002, -hz * 0.6], [L * 0.3, 0.002, hz * 0.6], [L * 0.3, 0.002, 0]]);
    g.add(wg); parts.wedge = wg; parts.wedgeDef = w;
  }
  // bolted-on bits (set 2): guards, pods, fins, masts, bumpers — each one can break off
  parts.bits = {};
  for (const bt of d.bits || []) {
    const mt = bt.mat === 'tpu' ? M.tpu : M.printed;
    let m;
    if (bt.arch) {
      // a wheel guard: a plate over the tyre on a bracket bolted to the frame edge
      m = new THREE.Group(); m.position.set(...bt.c); const sd = Math.sign(bt.c[2]);
      m.add(box(bt.box[0], bt.box[1], bt.box[2], mt, 0, 0, 0, 0.001));
      for (const x of [-0.32, 0.32]) m.add(box(0.008, 0.015, 0.004, mt, x * bt.box[0], -0.0075, -sd * (bt.box[2] / 2 + 0.0005), 0.0008));
    } else if (bt.box) m = box(bt.box[0], bt.box[1], bt.box[2], mt, bt.c[0], bt.c[1], bt.c[2], Math.min(0.0015, Math.min(...bt.box) / 2.2));
    else { m = new THREE.Group(); m.position.set(...bt.c); const c = cyl(bt.cyl[0], bt.cyl[1], mt, 12); m.add(c); if (bt.cyl[1] > 0.02) { const tip = new THREE.Mesh(new THREE.SphereGeometry(bt.cyl[0] * 1.8, 10, 8), M.led); tip.position.y = bt.cyl[1] / 2; m.add(tip); } }
    if (bt.id === 'fan') { const blades = box(bt.cyl[0] * 1.7, 0.001, 0.004, M.black, 0, bt.cyl[1] / 2 + 0.0006, 0, 0); m.add(blades); }
    g.add(m); parts.bits[bt.id] = m; parts.bitList.push(m);
  }
  g.traverse((o) => { if (o.isMesh && o.material !== M.blur && o.material !== M.led) { o.castShadow = true; o.receiveShadow = true; } });
  return { g, parts, d };
}
