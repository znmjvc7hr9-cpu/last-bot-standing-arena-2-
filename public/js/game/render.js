// 3D view: arena, robots, debris, sparks, smoke, fire, cameras. Reads only the match "view" (local or from the network).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { DESIGNS, ARENA, ARENAS } from '../sim/designs.js';
import { SAW, HAMMER, RAMP } from '../sim/hazards.js';
import { buildRobot, makeWheel, mats, box, PAINT } from './models.js';
import { Xray } from './xray.js';

export const TEAM = [0xff3b3b, 0x3b82ff];
const Y = 0xffd400;
const A = ARENA.half;

// ------------------------------------------------------------------ procedural textures
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  return t;
}
const rnd = (a, b) => a + Math.random() * (b - a);
function hazard(ctx, x, y, w, h, step = 24) {
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = '#111'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#ffd400';
  for (let i = -h; i < w + h; i += step * 2) { ctx.beginPath(); ctx.moveTo(x + i, y + h); ctx.lineTo(x + i + h, y); ctx.lineTo(x + i + h + step, y); ctx.lineTo(x + i + step, y + h); ctx.fill(); }
  ctx.restore();
}
function floorTextures() {
  const S = 2048, px = S / (2 * A);                // pixels per metre
  const map = canvasTex(S, S, (g) => {
    g.fillStyle = '#4d5258'; g.fillRect(0, 0, S, S);
    const img = g.getImageData(0, 0, S, S), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 22; d[i] += n; d[i + 1] += n; d[i + 2] += n + 2; }
    g.putImageData(img, 0, 0);
    // brushed streaks
    g.globalAlpha = 0.05; for (let i = 0; i < 900; i++) { g.strokeStyle = Math.random() < 0.5 ? '#fff' : '#000'; g.lineWidth = rnd(0.5, 2); const y = rnd(0, S); g.beginPath(); g.moveTo(0, y); g.lineTo(S, y + rnd(-6, 6)); g.stroke(); }
    // scratches and tyre marks
    g.globalAlpha = 0.25; for (let i = 0; i < 500; i++) { g.strokeStyle = '#c9ced6'; g.lineWidth = rnd(0.4, 1.4); g.beginPath(); const x = rnd(0, S), y = rnd(0, S), a = rnd(0, 6.28), l = rnd(10, 120); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.6 + rnd(-20, 20), y + Math.sin(a) * l * 0.6 + rnd(-20, 20), x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    g.globalAlpha = 0.07; for (let i = 0; i < 26; i++) { g.strokeStyle = '#111'; g.lineWidth = rnd(6, 12); g.beginPath(); const x = rnd(0, S), y = rnd(0, S); g.arc(x, y, rnd(60, 400), rnd(0, 6), rnd(0, 6) + rnd(0.3, 1.2)); g.stroke(); }
    g.globalAlpha = 1;
    // plate seams (4 plates of 1.2 m) + bolts
    g.strokeStyle = '#26292e'; g.lineWidth = 5;
    for (const k of [0, 0.5, 1]) { g.beginPath(); g.moveTo(k * S, 0); g.lineTo(k * S, S); g.moveTo(0, k * S); g.lineTo(S, k * S); g.stroke(); }
    g.fillStyle = '#2c2f34';
    for (let i = 0; i <= 8; i++) for (const k of [0.004, 0.5, 0.996]) { const p = (i / 8) * S; for (const [x, y] of [[p, k * S], [k * S, p]]) { g.beginPath(); g.arc(x, y, 7, 0, 6.3); g.fill(); g.fillStyle = '#80868e'; g.beginPath(); g.arc(x - 1.5, y - 1.5, 3, 0, 6.3); g.fill(); g.fillStyle = '#2c2f34'; } }
    // start squares
    const sq = (cx, col) => { g.globalAlpha = 0.55; g.strokeStyle = col; g.lineWidth = 10; const s = 0.3 * px; g.strokeRect(cx - s / 2, S / 2 - s / 2, s, s); g.globalAlpha = 1; };
    sq(S / 2 - 0.55 * px, '#ff3b3b'); sq(S / 2 + 0.55 * px, '#3b82ff');
    // centre: yellow ring + logo
    g.globalAlpha = 0.45; g.strokeStyle = '#ffd400'; g.lineWidth = 10; g.beginPath(); g.arc(S / 2, S / 2, 0.32 * px, 0, 6.3); g.stroke();
    g.globalAlpha = 0.2; g.fillStyle = '#ffd400'; g.font = '700 ' + Math.round(0.11 * px) + 'px Anton, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('LAST BOT', S / 2, S / 2 - 0.07 * px); g.fillText('STANDING', S / 2, S / 2 + 0.07 * px);
    g.globalAlpha = 1;
    // hazard border at the walls
    const b = 0.06 * px;
    hazard(g, 0, 0, S, b, 30); hazard(g, 0, S - b, S, b, 30);
    g.save(); g.translate(b, 0); g.rotate(Math.PI / 2); hazard(g, 0, 0, S, b, 30); g.restore();
    g.save(); g.translate(S, 0); g.rotate(Math.PI / 2); hazard(g, 0, 0, S, b, 30); g.restore();
  });
  const rough = canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#8a8a8a'; g.fillRect(0, 0, w, h);
    g.globalAlpha = 0.35; for (let i = 0; i < 2500; i++) { g.fillStyle = Math.random() < 0.5 ? '#fff' : '#555'; g.fillRect(rnd(0, w), rnd(0, h), rnd(1, 4), rnd(1, 4)); }
    g.globalAlpha = 0.4; for (let i = 0; i < 300; i++) { g.strokeStyle = '#3a3a3a'; g.lineWidth = rnd(0.5, 1.5); g.beginPath(); const x = rnd(0, w), y = rnd(0, h); g.moveTo(x, y); g.lineTo(x + rnd(-60, 60), y + rnd(-60, 60)); g.stroke(); }
  }, false);
  return { map, rough };
}
function scratchTex() {
  return canvasTex(1024, 256, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#fff';
    for (let i = 0; i < 160; i++) { g.globalAlpha = rnd(0.15, 0.6); g.lineWidth = rnd(0.3, 1.2); g.beginPath(); const x = rnd(0, w), y = rnd(h * 0.3, h); g.moveTo(x, y); g.lineTo(x + rnd(-80, 80), y + rnd(-30, 30)); g.stroke(); }
    // a few cracks / impact marks
    for (let i = 0; i < 6; i++) { const x = rnd(0, w), y = rnd(h * 0.4, h); g.globalAlpha = 0.7; for (let k = 0; k < 7; k++) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd(-40, 40), y + rnd(-30, 30)); g.stroke(); } }
  }, false);
}
function softDot() {
  return canvasTex(64, 64, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
}

// ------------------------------------------------------------------ FX: sparks, smoke, fire
class Sparks {
  constructor(scene, n = 600) {
    this.n = n; this.i = 0;
    this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.life = new Float32Array(n);
    this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 6); this.col = new Float32Array(n * 6);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.mesh = new THREE.LineSegments(this.geo, new THREE.LineBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    this.mesh.frustumCulled = false; scene.add(this.mesh);
  }
  emit(p, dir, count, speed) {
    for (let k = 0; k < count; k++) {
      const i = this.i = (this.i + 1) % this.n;
      this.p[i * 3] = p.x; this.p[i * 3 + 1] = p.y; this.p[i * 3 + 2] = p.z;
      const s = speed * (0.3 + Math.random());
      this.v[i * 3] = (dir.x + (Math.random() - 0.5) * 1.4) * s; this.v[i * 3 + 1] = (Math.abs(dir.y) * 0.5 + Math.random() * 0.9) * s; this.v[i * 3 + 2] = (dir.z + (Math.random() - 0.5) * 1.4) * s;
      this.life[i] = 0.25 + Math.random() * 0.6;
    }
  }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      const o = i * 3, o6 = i * 6;
      if (this.life[i] <= 0) { this.pos.fill(0, o6, o6 + 6); this.col.fill(0, o6, o6 + 6); continue; }
      this.life[i] -= dt;
      this.v[o + 1] -= 9.8 * dt;
      for (let a = 0; a < 3; a++) this.p[o + a] += this.v[o + a] * dt;
      if (this.p[o + 1] < 0.001) { this.p[o + 1] = 0.001; this.v[o + 1] *= -0.35; this.v[o] *= 0.6; this.v[o + 2] *= 0.6; }
      const tail = 0.016;
      this.pos[o6] = this.p[o]; this.pos[o6 + 1] = this.p[o + 1]; this.pos[o6 + 2] = this.p[o + 2];
      this.pos[o6 + 3] = this.p[o] - this.v[o] * tail; this.pos[o6 + 4] = this.p[o + 1] - this.v[o + 1] * tail; this.pos[o6 + 5] = this.p[o + 2] - this.v[o + 2] * tail;
      const h = Math.min(1, this.life[i] * 2.2);
      this.col[o6] = 3 * h; this.col[o6 + 1] = 1.9 * h * h; this.col[o6 + 2] = 0.5 * h * h * h;
      this.col[o6 + 3] = 1.2 * h; this.col[o6 + 4] = 0.4 * h; this.col[o6 + 5] = 0.05 * h;
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.color.needsUpdate = true;
  }
}
class Puffs {          // smoke or fire sprites
  constructor(scene, tex, n, fire) {
    this.fire = fire; this.list = [];
    for (let i = 0; i < n; i++) {
      const m = new THREE.SpriteMaterial({ map: tex, color: fire ? 0xff8a2a : 0x3a3a3a, transparent: true, opacity: 0, depthWrite: false, blending: fire ? THREE.AdditiveBlending : THREE.NormalBlending });
      const s = new THREE.Sprite(m); s.visible = false; scene.add(s);
      this.list.push({ s, life: 0, max: 1, v: new THREE.Vector3() });
    }
    this.i = 0;
  }
  emit(p, size = 0.06) {
    const q = this.list[this.i = (this.i + 1) % this.list.length];
    q.s.position.set(p.x + (Math.random() - 0.5) * 0.04, p.y + 0.02, p.z + (Math.random() - 0.5) * 0.04);
    q.life = q.max = this.fire ? 0.35 + Math.random() * 0.3 : 1.6 + Math.random() * 1.4;
    q.v.set((Math.random() - 0.5) * 0.08, this.fire ? 0.35 + Math.random() * 0.3 : 0.12 + Math.random() * 0.12, (Math.random() - 0.5) * 0.08);
    q.size = size; q.s.visible = true;
  }
  update(dt) {
    for (const q of this.list) {
      if (q.life <= 0) { q.s.visible = false; continue; }
      q.life -= dt; const k = 1 - q.life / q.max;
      q.s.position.addScaledVector(q.v, dt);
      const sz = q.size * (this.fire ? 1 - k * 0.6 : 1 + k * 4);
      q.s.scale.set(sz, sz, sz);
      q.s.material.opacity = this.fire ? (1 - k) * 0.9 : Math.sin(k * Math.PI) * 0.55;
      if (this.fire) q.s.material.color.setRGB(1, 0.55 - k * 0.35, 0.15 * (1 - k));
    }
  }
}

// ------------------------------------------------------------------ renderer
export class View3D {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.quality = opts.quality || 'high';
    const R = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    R.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.quality === 'high' ? 2 : 1));
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
    R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 0.95;
    const S = this.scene = new THREE.Scene();
    S.background = new THREE.Color(0x0b0c0e); S.fog = new THREE.Fog(0x0b0c0e, 7, 22);
    const pm = new THREE.PMREMGenerator(R);
    S.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; S.environmentIntensity = 0.32;
    this.cam = new THREE.PerspectiveCamera(36, 1, 0.02, 60);
    this.cam.position.set(0, 2.2, 2.6); this.cam.lookAt(0, 0, 0);
    this.camMode = 'tv'; this.camT = new THREE.Vector3(); this.camP = new THREE.Vector3(0, 2.2, 2.6); this.shake = 0; this.follow = 0;
    this.buildArena();
    this.sparks = new Sparks(S);
    const dot = softDot();
    this.smoke = new Puffs(S, dot, 140, false); this.fire = new Puffs(S, dot, 90, true);
    this.flash = new THREE.PointLight(0xffc070, 0, 1.6, 2); S.add(this.flash);
    this.fireLights = [0, 1].map(() => { const l = new THREE.PointLight(0xff6a1a, 0, 1.2, 2); S.add(l); return l; });
    this.robots = []; this.debris = new Map(); this.xray = new Xray(); this.xrayRects = null;
    this.composer = null; this.setQuality(this.quality);
    this.resize(); window.addEventListener('resize', () => this.resize());
  }
  setQuality(q) {
    this.quality = q;
    this.r.setPixelRatio(Math.min(window.devicePixelRatio || 1, q === 'high' ? 2 : 1));
    this.key.shadow.mapSize.set(q === 'high' ? 2048 : 1024, q === 'high' ? 2048 : 1024);
    if (this.key.shadow.map) { this.key.shadow.map.dispose(); this.key.shadow.map = null; }
    if (q === 'high') {
      this.composer = new EffectComposer(this.r);
      this.composer.addPass(new RenderPass(this.scene, this.cam));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.32, 0.3, 0.97);
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
    } else this.composer = null;
    this.resize();
  }
  resize() {
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight;
    this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    if (this.composer) this.composer.setSize(w, h);
  }
  buildArena() {
    const S = this.scene;
    // lights
    S.add(new THREE.HemisphereLight(0x9fb4d0, 0x1a1a1a, 0.35));
    const key = this.key = new THREE.SpotLight(0xfff3e0, 2.1, 0, 0.62, 0.6, 0);
    key.position.set(0.3, 3.4, 0.6); key.target.position.set(0, 0, 0);
    key.castShadow = true; key.shadow.bias = -0.0001; key.shadow.normalBias = 0.003; key.shadow.camera.near = 1.5; key.shadow.camera.far = 5;
    S.add(key, key.target);
    for (const [x, z, c] of [[-2.6, -2.6, 0xd8e6ff], [2.6, -2.6, 0xffe2c2], [-2.6, 2.6, 0xffe2c2], [2.6, 2.6, 0xd8e6ff]]) {
      const s = new THREE.SpotLight(c, 0.75, 0, 0.5, 0.7, 0); s.position.set(x, 2.3, z); s.target.position.set(0, 0, 0); S.add(s, s.target);
    }
    // floor
    const { map, rough } = floorTextures();
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(2 * A, 2 * A), new THREE.MeshStandardMaterial({ map, roughnessMap: rough, roughness: 0.8, metalness: 0.55 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; S.add(floor);
    // venue floor
    const venue = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.95, metalness: 0 }));
    venue.rotation.x = -Math.PI / 2; venue.position.y = -0.002; venue.receiveShadow = true; S.add(venue);
    // walls: steel kick plate with hazard band, polycarbonate above, steel frame
    const kick = 0.08, H = ARENA.wall;
    const kickTex = canvasTex(1024, 64, (g, w, h) => { g.fillStyle = '#3d4147'; g.fillRect(0, 0, w, h); g.globalAlpha = 0.2; for (let i = 0; i < 300; i++) { g.fillStyle = Math.random() < 0.5 ? '#000' : '#aaa'; g.fillRect(rnd(0, w), rnd(0, h), rnd(1, 10), 1); } g.globalAlpha = 1; hazard(g, 0, 0, w, h * 0.32, 18); });
    const kickMat = new THREE.MeshStandardMaterial({ map: kickTex, metalness: 0.8, roughness: 0.45 });
    const polyMat = new THREE.MeshPhysicalMaterial({ color: 0xdfeaff, metalness: 0, roughness: 0.06, transparent: true, opacity: 0.13, alphaMap: scratchTex(), side: THREE.DoubleSide, depthWrite: false, clearcoat: 1, clearcoatRoughness: 0.05 });
    polyMat.alphaMap.wrapS = THREE.RepeatWrapping;
    const polyBase = new THREE.MeshPhysicalMaterial({ color: 0xdfeaff, metalness: 0, roughness: 0.05, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false, clearcoat: 1 });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x2a2d31, metalness: 0.85, roughness: 0.4 });
    const yMat = new THREE.MeshStandardMaterial({ color: Y, metalness: 0.2, roughness: 0.5 });
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group(); g.rotation.y = (i * Math.PI) / 2;
      const kp = new THREE.Mesh(new THREE.BoxGeometry(2 * A, kick, 0.012), kickMat); kp.position.set(0, kick / 2, -A - 0.006); kp.receiveShadow = true; kp.castShadow = true; g.add(kp);
      for (const m of [polyBase, polyMat]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(2 * A, H - kick), m); p.position.set(0, kick + (H - kick) / 2, -A - 0.004); p.renderOrder = 3; g.add(p); }
      const top = new THREE.Mesh(new THREE.BoxGeometry(2 * A + 0.06, 0.03, 0.04), frameMat); top.position.set(0, H, -A - 0.01); g.add(top);
      for (const x of [-A, -A / 2, 0, A / 2]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.035, H + 0.02, 0.035), x === -A ? yMat : frameMat); post.position.set(x, H / 2, -A - 0.02); post.castShadow = true; g.add(post); }
      S.add(g);
    }
    // venue: lighting truss and fixtures, a few crates, a far wall with the brand stripes
    const truss = new THREE.MeshStandardMaterial({ color: 0x23262b, metalness: 0.8, roughness: 0.5 });
    for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.12, 0.12), truss); b.position.set(0, 3.6, s * 2.6); S.add(b); const c = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 5.2), truss); c.position.set(s * 3.2, 3.6, 0); S.add(c); }
    const lamp = new THREE.MeshBasicMaterial({ color: 0xfff1d6 });
    for (const [x, z] of [[-2.6, -2.6], [2.6, -2.6], [-2.6, 2.6], [2.6, 2.6], [-1, -2.6], [1, -2.6], [-1, 2.6], [1, 2.6]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 16), lamp); l.position.set(x, 3.5, z); S.add(l); }
    const bandTex = canvasTex(2048, 64, (g, w, h) => hazard(g, 0, 0, w, h, 40));
    bandTex.wrapS = THREE.RepeatWrapping; bandTex.repeat.set(3, 1);
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x101215, roughness: 0.9 });
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group(); g.rotation.y = (i * Math.PI) / 2;
      const w = new THREE.Mesh(new THREE.PlaneGeometry(16, 6), wallMat); w.position.set(0, 3, -7); g.add(w);
      const band = new THREE.Mesh(new THREE.PlaneGeometry(16, 0.35), new THREE.MeshStandardMaterial({ map: bandTex, roughness: 0.6, emissive: 0x222200, emissiveMap: bandTex, emissiveIntensity: 0.25 })); band.position.set(0, 1.2, -6.98); g.add(band);
      S.add(g);
    }
    const crate = new THREE.MeshStandardMaterial({ color: 0x2b2e33, metalness: 0.4, roughness: 0.6 });
    for (const [x, z, s] of [[-2.2, 1.9, 0.5], [-2.7, 1.5, 0.4], [2.3, -2.0, 0.6], [2.9, 1.8, 0.45]]) { const c = new THREE.Mesh(new THREE.BoxGeometry(s, s * 0.8, s), crate); c.position.set(x, s * 0.4, z); c.castShadow = true; c.receiveShadow = true; S.add(c); }
  }

  setRobots(list) {      // list: [{k, team}]
    for (const r of this.robots) this.scene.remove(r.g);
    this.robots = list.map((x, i) => { const b = buildRobot(x.k, x.team ?? i); this.scene.add(b.g); return b; });
    this.xray.setRobots(list.map((x, i) => ({ k: x.k, team: x.team ?? i })));
    for (const [, d] of this.debris) this.scene.remove(d);
    this.debris.clear();
  }

  // apply a view (positions etc.)
  // hazards of the current arena (saws, hammer, pit, ramps); rebuilt when the arena changes
  setArena(key) {
    if (this.arenaKey === key) return;
    this.arenaKey = key;
    if (this.hzG) { this.scene.remove(this.hzG); this.hzG = null; }
    const cfg = ARENAS[key] || {}, g = new THREE.Group(); this.hzG = g; this.hz3 = { saws: [], hammer: null, pit: null };
    const steel = new THREE.MeshStandardMaterial({ color: 0x8a9099, metalness: 0.9, roughness: 0.35 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 1, metalness: 0 });
    const stripes = canvasTex(256, 32, (c, w, h) => hazard(c, 0, 0, w, h, 10)); stripes.wrapS = THREE.RepeatWrapping;
    const yb = new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.6 });
    const border = (x, z, hx, hz, w = 0.012) => {
      for (const [px, pz, sx, sz] of [[x, z - hz - w / 2, hx * 2 + w * 2, w], [x, z + hz + w / 2, hx * 2 + w * 2, w], [x - hx - w / 2, z, w, hz * 2], [x + hx + w / 2, z, w, hz * 2]]) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.0015, sz), yb); m.position.set(px, 0.0008, pz); m.receiveShadow = true; g.add(m);
      }
    };
    // floor saws: a dark slot with a hazard border, a toothed blade that rises out of it
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0xc9ced6, metalness: 1, roughness: 0.25 });
    for (const [x, z] of cfg.saws || []) {
      const slot = new THREE.Mesh(new THREE.BoxGeometry(SAW.slot * 2, 0.001, 0.014), dark); slot.position.set(x, 0.0006, z); g.add(slot);
      border(x, z, SAW.slot, 0.007, 0.01);
      const blade = new THREE.Group(), disc = new THREE.Mesh(new THREE.CylinderGeometry(SAW.r, SAW.r, 0.003, 40), bladeMat);
      disc.rotation.x = Math.PI / 2; blade.add(disc);
      for (let i = 0; i < 16; i++) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.008, 0.0035), bladeMat); const a = (i / 16) * Math.PI * 2; t.position.set(Math.cos(a) * SAW.r, Math.sin(a) * SAW.r, 0); t.rotation.z = a + 0.6; blade.add(t); }
      blade.position.set(x, -SAW.r, z); blade.castShadow = true; g.add(blade);
      this.hz3.saws.push(blade);
    }
    // the hammer: a post at the wall, an arm, a heavy head; plus its strike zone painted on the floor
    if (cfg.hammer) {
      const sd = cfg.hammer.side || -1, hx = cfg.hammer.x || 0, pz = sd * (A - 0.05);
      const zone = new THREE.Mesh(new THREE.RingGeometry(HAMMER.zoneR - 0.012, HAMMER.zoneR, 40), new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.55 }));
      zone.rotation.x = -Math.PI / 2; zone.position.set(hx, 0.0012, sd * (A - 0.05 - HAMMER.reach)); g.add(zone);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 0.08), new THREE.MeshStandardMaterial({ color: 0x2a2d31, metalness: 0.8, roughness: 0.4 })); post.position.set(hx, 0.06, pz); post.castShadow = true; g.add(post);
      const piv = new THREE.Group(); piv.position.set(hx, 0.1, pz); g.add(piv);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.025, HAMMER.reach), new THREE.MeshStandardMaterial({ color: Y, metalness: 0.3, roughness: 0.5 })); arm.position.set(0, 0, -sd * HAMMER.reach / 2); arm.castShadow = true; piv.add(arm);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.07), steel); head.position.set(0, -0.03, -sd * HAMMER.reach); head.castShadow = true; piv.add(head);
      this.hz3.hammer = { piv, sd };
    }
    // the pit: a black hole with a hazard border and two lid halves that swing down
    if (cfg.pit) {
      const P = cfg.pit;
      const hole = new THREE.Mesh(new THREE.PlaneGeometry(P.h * 2, P.h * 2), new THREE.MeshBasicMaterial({ color: 0x000000 })); hole.rotation.x = -Math.PI / 2; hole.position.set(P.x, 0.0009, P.z); hole.visible = false; g.add(hole);
      border(P.x, P.z, P.h, P.h, 0.018);
      const lidMat = new THREE.MeshStandardMaterial({ color: 0x5a6068, metalness: 0.85, roughness: 0.45 }), lids = [];
      for (const s2 of [-1, 1]) { const hinge = new THREE.Group(); hinge.position.set(P.x + s2 * P.h, 0.001, P.z); const lid = new THREE.Mesh(new THREE.BoxGeometry(P.h, 0.003, P.h * 2), lidMat); lid.position.set(-s2 * P.h / 2, 0, 0); lid.receiveShadow = true; hinge.add(lid); g.add(hinge); lids.push({ hinge, s: s2 }); }
      this.hz3.pit = { hole, lids };
    }
    // kick ramps: sloped steel plates along every wall, low edge towards the middle, high edge at the wall
    if (cfg.ramps) {
      const run = RAMP.run, ang = RAMP.ang, L = run / Math.cos(ang), H = run * Math.tan(ang);
      const mat = new THREE.MeshStandardMaterial({ color: 0x4a4f56, metalness: 0.85, roughness: 0.4 });
      for (let i = 0; i < 4; i++) {
        const w = new THREE.Group(); w.rotation.y = (i * Math.PI) / 2;
        // in this group the wall is at z = -A; the plate's local +z points to the middle and has to go DOWN
        const p = new THREE.Mesh(new THREE.BoxGeometry(2 * A - 2 * run, 0.004, L), mat); p.position.set(0, H / 2, -A + run / 2); p.rotation.x = ang; p.receiveShadow = true; p.castShadow = true; w.add(p);
        const band = new THREE.Mesh(new THREE.BoxGeometry(2 * A - 2 * run, 0.0045, 0.01), yb); band.position.set(0, 0.0025, -A + run - 0.005); band.rotation.x = ang; w.add(band);
        g.add(w);
      }
      // corner pieces: where two ramps meet, a small triangle-ish block so there is no gap
      for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const c = new THREE.Mesh(new THREE.ConeGeometry(run * 0.95, H, 4, 1), mat); c.rotation.y = Math.PI / 4; c.position.set(sx * (A - run * 0.55), H / 2, sz * (A - run * 0.55)); c.scale.set(1, 1, 1); g.add(c);
      }
    }
    this.scene.add(g);
  }

  apply(view) {
    if (view.ar !== undefined) this.setArena(view.ar);
    if (view.hz && this.hz3) {
      this.hz3.saws.forEach((b, i) => { const u = view.hz.s[i] || 0; b.position.y = -SAW.r + 0.004 + u * SAW.up; b.rotation.z -= u * 0.9; b.visible = u > 0.02; });
      if (this.hz3.hammer && view.hz.h !== null) this.hz3.hammer.piv.rotation.x = this.hz3.hammer.sd * view.hz.h;
      if (this.hz3.pit && view.hz.p !== null) { const o = view.hz.p; this.hz3.pit.hole.visible = o > 0.02; this.hz3.pit.lids.forEach((l) => (l.hinge.rotation.z = l.s * o * 1.5)); }
    }
    view.r.forEach((s, i) => {
      const R = this.robots[i]; if (!R) return;
      R.g.position.set(s.p[0], s.p[1], s.p[2]); R.g.quaternion.set(s.q[0], s.q[1], s.q[2], s.q[3]);
      R.parts.wheels.forEach((w, k) => { w.rotation.z = -(s.wa[k] || 0); w.visible = !!s.won[k]; });
      for (const f in R.parts.armor) R.parts.armor[f].visible = s.ar[f] !== 0;
      if (R.parts.inside) R.parts.inside.visible = s.ar.bottom !== 0;
      if (s.bits) R.parts.bitList.forEach((b, k) => (b.visible = s.bits[k] !== 0));
      const P = R.parts;
      if (P.weapon) {
        const sp = Math.abs(s.wpw), blurK = Math.min(1, Math.max(0, (sp - 60) / 500));
        if (R.d.weapon.type === 'hspin') P.weapon.rotation.y = s.wpa; else P.weapon.rotation.z = s.wpa;
        P.blur.material.opacity = blurK * 0.2;
        P.weapon.visible = blurK < 0.98 || Math.random() < 0.35;
      }
      if (P.wedge) { const w = P.wedgeDef, up = s.wu || 1; P.wedge.position.set(w.hinge[0], -w.hinge[1] * up, 0); P.wedge.rotation.z = s.wg; P.wedge.scale.y = up; }
      // battered armor gets darker
      const a = s.tm && s.tm.a;
      if (a) { const k = a.top >= 0 ? 0.45 + 0.55 * a.top : 1; P.M.paint.color.setScalar(k); P.M.paintPlain.color.setHex(PAINT[i]).multiplyScalar(k); }
      if (P.led) P.led.visible = !(s.tm && (s.tm.bs === 'fire' || s.tm.bs === 'dead' || s.tm.V < 4.6)) && (s.tm.rx !== 2);
    });
    const seen = new Set();
    for (const d of view.d || []) {
      seen.add(d.id);
      let m = this.debris.get(d.id);
      if (!m) {
        const R = this.robots[d.tm], M = R ? R.parts.M : mats(0);
        if (d.k === 'wheel') m = makeWheel(R ? R.d : DESIGNS.fang, M);
        else if (d.k === 'bit' && R && R.parts.bits[d.f]) { m = new THREE.Group(); const c = R.parts.bits[d.f].clone(true); c.visible = true; c.position.set(0, 0, 0); m.add(c); }
        else if ((d.k === 'chunk' || d.k === 'chip') && d.s) { const src = R && R.parts.armor[d.f]; const mt = src ? (src.isMesh ? src.material : src.children[0].material) : M.ti; m = box(d.s[0], d.s[1], d.s[2], mt, 0, 0, 0, 0); }
        else if (R && R.parts.armor[d.f]) {
          // a copy of the exact plate that just vanished from the robot, centred on the debris body
          const src = R.parts.armor[d.f]; m = new THREE.Group();
          const c = src.clone(true); c.visible = true; c.position.set(0, 0, 0); m.add(c);
          // the bottom plate takes the electronics bolted to it (battery, boards, receiver, wires)
          if (d.f === 'bottom' && R.parts.inside) { const ic = R.parts.inside.clone(true); ic.visible = true; ic.position.sub(src.position); m.add(ic); }
        } else { m = box(0.1, 0.003, 0.07, M.ti, 0, 0, 0, 0.001); }
        m.traverse((o) => { if (o.isMesh) o.castShadow = true; });
        this.scene.add(m); this.debris.set(d.id, m);
      }
      m.position.set(d.p[0], d.p[1], d.p[2]); m.quaternion.set(d.q[0], d.q[1], d.q[2], d.q[3]);
      if (d.k === 'wheel') m.children.forEach(() => {});
    }
    for (const [id, m] of this.debris) if (!seen.has(id)) { this.scene.remove(m); this.debris.delete(id); }
  }

  // a dent: push the plate's vertices in (and screws on it), smooth falloff around the hit point
  dent(e) {
    const R = this.robots[e.r]; if (!R) return;
    const obj = R.parts.armor[e.face]; if (!obj) return;
    const IN = { top: [0, -1, 0], bottom: [0, 1, 0], front: [-1, 0, 0], back: [1, 0, 0], left: [0, 0, 1], right: [0, 0, -1] }[e.face];
    R.g.updateMatrixWorld(true);
    const pW = R.g.localToWorld(new THREE.Vector3(...e.p));
    const dW = new THREE.Vector3(...IN).transformDirection(R.g.matrixWorld);
    const inv = new THREE.Matrix4(), v = new THREE.Vector3(), rel = new THREE.Vector3(), r2 = e.rad * e.rad;
    obj.traverse((o) => {
      if (!o.isMesh) return;
      inv.copy(o.matrixWorld).invert();
      const pL = pW.clone().applyMatrix4(inv), dL = dW.clone().transformDirection(inv);
      if (o.userData.deform) {
        const pos = o.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i); rel.copy(v).sub(pL);
          const along = rel.dot(dL); rel.addScaledVector(dL, -along);
          const w = Math.exp(-rel.lengthSq() / r2);
          if (w > 0.01) { v.addScaledVector(dL, e.d * w); pos.setXYZ(i, v.x, v.y, v.z); }
        }
        pos.needsUpdate = true; o.geometry.computeVertexNormals(); o.geometry.computeBoundingSphere();
      } else if (o.parent && o.parent !== R.g && o.parent.userData.deform) {
        // a screw or boss sitting on the plate rides along with the dent
        const pinv = new THREE.Matrix4().copy(o.parent.matrixWorld).invert();
        const pP = pW.clone().applyMatrix4(pinv), dP = dW.clone().transformDirection(pinv);
        rel.copy(o.position).sub(pP); const along = rel.dot(dP); rel.addScaledVector(dP, -along);
        const w = Math.exp(-rel.lengthSq() / r2);
        if (w > 0.01) o.position.addScaledVector(dP, e.d * w);
      }
    });
  }
  // a crack: a few dark jagged lines on the outside of the plate
  crack(e) {
    const R = this.robots[e.r]; if (!R) return;
    const obj = R.parts.armor[e.face]; if (!obj) return;
    const OUT = { top: [0, 1, 0], bottom: [0, -1, 0], front: [1, 0, 0], back: [-1, 0, 0], left: [0, 0, -1], right: [0, 0, 1] }[e.face];
    R.g.updateMatrixWorld(true);
    const host = obj.isMesh ? obj : obj.children.find((c) => c.isMesh) || obj;
    const inv = new THREE.Matrix4().copy(host.matrixWorld).invert();
    const pL = R.g.localToWorld(new THREE.Vector3(...e.p)).applyMatrix4(inv);
    const n = new THREE.Vector3(...OUT).transformDirection(R.g.matrixWorld).transformDirection(inv);
    const t1 = new THREE.Vector3().crossVectors(n, Math.abs(n.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize(), t2 = new THREE.Vector3().crossVectors(n, t1);
    const mat = new THREE.MeshBasicMaterial({ color: 0x050505 });
    let cur = pL.clone().addScaledVector(n, 0.0004);
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * Math.PI * 2, L = 0.004 + Math.random() * 0.008;
      const dir = t1.clone().multiplyScalar(Math.cos(a)).addScaledVector(t2, Math.sin(a));
      const seg = new THREE.Mesh(new THREE.BoxGeometry(L, 0.0007, 0.0007), mat);
      seg.position.copy(cur).addScaledVector(dir, L / 2);
      seg.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
      host.add(seg); cur.addScaledVector(dir, L * 0.9);
    }
  }

  fxEvent(e) {
    if (e.k === 'hit' && e.t !== undefined && e.E > 2) this.xray.hit(e.t, e.lp);
    if (e.k === 'dent') return this.dent(e);
    if (e.k === 'crack') return this.crack(e);
    if (e.k === 'zap') { const R = this.robots[e.r]; if (!R) return; const p = R.g.localToWorld(new THREE.Vector3(...e.p)); this.sparks.emit(p, { x: 0, y: 1, z: 0 }, 30, 1.2); this.flash.position.copy(p); this.flash.intensity = 3; return; }
    if (e.k === 'hit') {
      const E = e.E || 1, big = e.kind === 'weapon' || e.kind === 'wallspin';
      this.sparks.emit(e.p, e.n || { x: 0, y: 1, z: 0 }, Math.min(160, Math.round((big ? 10 : 3) + E * (big ? 2.2 : 1))), big ? 2.2 + Math.min(4, E / 12) : 1.2);
      this.flash.position.set(e.p.x, e.p.y + 0.03, e.p.z); this.flash.intensity = Math.min(8, (big ? 1.5 : 0.4) + E * 0.12);
      this.shake = Math.max(this.shake, Math.min(0.03, E * 0.0006));
      if (E > 15) for (let i = 0; i < 3; i++) this.smoke.emit(e.p, 0.04);
    }
  }

  frame(view, dt, focus) {
    // smoke and fire from robots
    view.r.forEach((s, i) => {
      const p = { x: s.p[0], y: s.p[1], z: s.p[2] };
      if (s.sm > 0.05 && Math.random() < s.sm * dt * 30) this.smoke.emit(p, 0.05 + s.sm * 0.05);
      const fl = this.fireLights[i];
      if (s.fi) { if (Math.random() < dt * 40) this.fire.emit(p, 0.07); if (Math.random() < dt * 12) this.smoke.emit(p, 0.08); fl.position.set(p.x, p.y + 0.08, p.z); fl.intensity = 1.2 + Math.random() * 0.8; }
      else fl.intensity = 0;
    });
    // rubbing tyres and a dragging weapon throw sparks; a bent bar wobbles
    view.r.forEach((s, i) => {
      const R = this.robots[i]; if (!R || !s.tm) return;
      const moving = Math.abs(s.cmd[0]) + Math.abs(s.cmd[1]) > 0.2;
      s.tm.m.forEach((m, k) => { if (m[4] && moving && Math.random() < dt * (m[4] === 2 ? 30 : 14)) { const w = R.parts.wheels[k]; if (w) this.sparks.emit(w.getWorldPosition(new THREE.Vector3()), { x: 0, y: 1, z: 0 }, 3, 0.8); } });
      if (s.tm.wr && Math.abs(s.wpw) > 80 && R.parts.weapon && Math.random() < dt * 40) this.sparks.emit(R.parts.weapon.getWorldPosition(new THREE.Vector3()), { x: 0, y: 1, z: 0 }, 5, 1.5);
      if (R.parts.bar) R.parts.bar.rotation.x = (s.tm.wb || 0) * 2.5;
    });
    this.sparks.update(dt); this.smoke.update(dt); this.fire.update(dt);
    this.flash.intensity *= Math.max(0, 1 - dt * 14);
    // camera
    const rs = view.r.map((s) => new THREE.Vector3(s.p[0], s.p[1], s.p[2])).filter((v) => Number.isFinite(v.x + v.y + v.z));
    let tgt, pos;
    // no robots yet (an online guest before the first picture arrives): keep the camera where it is.
    // (dividing by zero robots once made the camera NaN for good, and the whole scene stayed black)
    if (!rs.length && this.camMode !== 'free' && this.camMode !== 'top') { tgt = this.camT.clone(); pos = this.camP.clone(); }
    if (tgt) { /* kept */ }
    else if (this.camMode === 'free' && this.free) { tgt = new THREE.Vector3(...this.free.tgt); pos = new THREE.Vector3(...this.free.pos); }
    else if (this.camMode === 'replay' && this.replayCam) {
      // replay shots framing both robots: slow orbit, low at floor level, high above
      const rc = this.replayCam;
      // follow the robot that took the hit; take the other one into the shot while they are close
      const fi = rc.focus ?? 0, me = rs[fi] || rs[0], other = rs[1 - fi];
      const sep = other ? me.distanceTo(other) : 9, near = sep < 0.8;
      const c = near ? me.clone().lerp(other, 0.45) : me.clone();
      const R = near ? Math.max(0.5, Math.min(1.0, 0.42 + sep * 0.6)) : 0.55;
      c.y = Math.max(0.02, c.y * 0.9);
      if (rc.kind === 'orbit') { const a = rc.ang + rc.t * 0.28; pos = c.clone().add(new THREE.Vector3(Math.cos(a) * R, 0.2 + R * 0.28, Math.sin(a) * R)); }
      else if (rc.kind === 'low') { const a = rc.ang; pos = c.clone().add(new THREE.Vector3(Math.cos(a) * R * 0.85, 0.03, Math.sin(a) * R * 0.85)); pos.y = Math.max(0.045, pos.y); }
      else { pos = c.clone().add(new THREE.Vector3(Math.cos(rc.ang) * R * 0.3, 0.85 + R * 0.6, Math.sin(rc.ang) * R * 0.3)); }
      const lim = A - 0.04; pos.x = Math.max(-lim, Math.min(lim, pos.x)); pos.z = Math.max(-lim, Math.min(lim, pos.z));
      tgt = c;
    }
    else if (this.camMode === 'top') { tgt = new THREE.Vector3(0, 0, 0); pos = new THREE.Vector3(0, 3.9, 0.35); }
    else if (this.camMode === 'corner' || this.camMode === 'driver') {
      const mid = rs.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / Math.max(1, rs.length));
      tgt = new THREE.Vector3(mid.x * 0.85, 0.02, mid.z * 0.85);
      if (this.camMode === 'corner') pos = new THREE.Vector3(A + 0.25, 1.55, A + 0.25);              // high in a corner of the hall
      else pos = new THREE.Vector3(focus === 1 ? 0.6 : -0.6, 0.8, A + 1.0);                         // the drivers' booth, behind the glass
    }
    else if (this.camMode === 'chase' && view.r[focus]) {
      const s = view.r[focus], q = new THREE.Quaternion(s.q[0], s.q[1], s.q[2], s.q[3]);
      const f = new THREE.Vector3(1, 0, 0).applyQuaternion(q); f.y = 0; f.normalize();
      tgt = rs[focus].clone().addScaledVector(f, 0.35); pos = rs[focus].clone().addScaledVector(f, -0.55).add(new THREE.Vector3(0, 0.34, 0));
    } else {
      const mid = rs.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / rs.length);
      const sep = rs.length > 1 ? rs[0].distanceTo(rs[1]) : 0.5;
      tgt = new THREE.Vector3(mid.x * 0.9, 0, mid.z * 0.9 + 0.04);
      const vf = THREE.MathUtils.degToRad(this.cam.fov) / 2, hf = Math.atan(Math.tan(vf) * this.cam.aspect);
      const dist = Math.min(3.2, Math.max(0.9, (sep / 2 + 0.28) / Math.tan(Math.min(vf * 1.15, hf) * 0.92)));
      pos = tgt.clone().add(new THREE.Vector3(mid.x * 0.08, dist * 0.84, dist * 0.54));
      // stay above the arena (never look through the near wall's frame): trade depth for height
      const lim = A - 0.12;
      if (pos.z > lim) { pos.y += (pos.z - lim) * 1.2; pos.z = lim; }
      pos.x = Math.max(-lim, Math.min(lim, pos.x));
    }
    const fov = this.camMode === 'driver' ? 34 : this.camMode === 'corner' ? 40 : this.camMode === 'replay' ? (this.replayCam && this.replayCam.kind === 'low' ? 46 : 40) : 36;
    if (this.cam.fov !== fov) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); }
    const k = this.snapCam ? 1 : 1 - Math.exp(-dt * (this.camMode === 'chase' ? 6 : this.camMode === 'driver' ? 4 : this.camMode === 'replay' ? 3 : 2.5));
    if (this.camMode === 'replay') this.snapCam = false;
    this.camT.lerp(tgt, k); this.camP.lerp(pos, k);
    if (!Number.isFinite(this.camT.x + this.camT.y + this.camT.z + this.camP.x + this.camP.y + this.camP.z)) { this.camT.set(0, 0, 0); this.camP.set(0, 2.2, 1.6); }
    this.shake *= Math.max(0, 1 - dt * 8);
    const sh = this.shake;
    this.cam.position.set(this.camP.x + (Math.random() - 0.5) * sh, this.camP.y + (Math.random() - 0.5) * sh, this.camP.z + (Math.random() - 0.5) * sh);
    this.cam.lookAt(this.camT);
    if (this.composer) this.composer.render(); else this.r.render(this.scene, this.cam);
    // damage views under the telemetry panels
    if (this.xrayRects && view.r.length) {
      const rects = this.xrayRects();
      if (rects) { this.xray.update(view, dt); this.xray.render(this.r, rects, this.canvas.clientHeight); }
    }
  }
}
