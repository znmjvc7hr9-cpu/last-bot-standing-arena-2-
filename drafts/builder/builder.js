// Robot builder: a "build" is a list of real parts (see parts.js) on one of the frame layouts.
// compile(build) turns it into the physical design the simulation runs; analyze(build) gives the numbers
// and plain-English warnings the garage shows (weight, price, speed, push, weapon energy, what will overheat).
// Later: custom frames imported from STL replace the layout geometry.
import { DRIVE_MOTORS, WEAPON_MOTORS, DRIVE_ESCS, WEAPON_ESCS, BATTERIES, WHEELS, MATERIALS, WEAPON_MATS, RECEIVER, byId } from './parts.js';

export const CLASS_G = 500;                    // Season 01: 500 g, must fit a 20 cm cube
export const CUBE_MM = 200;
const RPM = (rpm) => rpm * 2 * Math.PI / 60;
const ARMOR_K = 0.14;                          // J per (cm2 * mm * toughness)
const FACE_GROUPS = ['plates', 'front', 'back', 'sides'];

// Frame layouts (the part of the robot you can't change yet; STL frames will come later)
export const LAYOUTS = {
  bar: {
    name: 'BAR SPINNER FRAME', weapon: 'hspin', weaponName: 'BAR SPINNER', frameG: 30, wheels: [[-0.035, -0.058], [-0.035, 0.058]],
    core: { c: [-0.012, 0, 0], h: [0.066, 0.021, 0.046] }, rails: { x: -0.022, z: 0.071, h: [0.05, 0.015, 0.004] },
    battery: [-0.05, 0, 0], rx: [-0.01, 0, 0.022], esc: [0.0, 0, -0.02],
    blurb: 'Horizontal bar spinner on a 2WD frame. The bar sweeps in front at mid height, between the top and bottom plates.',
  },
  drum: {
    name: 'DRUM FRAME', weapon: 'drum', weaponName: 'DRUM', frameG: 35, wheels: [[0.03, -0.056], [-0.05, -0.056], [0.03, 0.056], [-0.05, 0.056]],
    core: { c: [-0.022, 0, 0], h: [0.06, 0.021, 0.04] }, rails: { x: -0.008, z: 0.07, h: [0.07, 0.015, 0.004] },
    battery: [-0.055, 0, 0], rx: [-0.02, 0, 0.02], esc: [-0.03, 0, -0.02], wmotor: [0.02, 0, 0],
    blurb: 'Vertical drum on a 4WD frame. Hits low and throws robots up. The drum reverses by itself when the robot is flipped.',
  },
  wedge: {
    name: 'WEDGE FRAME', weapon: null, weaponName: 'HINGED WEDGE', frameG: 25, wheels: [[0.03, -0.048], [-0.045, -0.048], [0.03, 0.048], [-0.045, 0.048]],
    core: { c: [-0.015, 0, 0], h: [0.062, 0.021, 0.062] }, hinge: [0.047, 0.0185], tipX: 0.11,
    battery: [-0.045, 0, 0], rx: [-0.01, 0, 0.025], esc: [-0.03, 0, -0.025],
    blurb: 'No weapon: a strong 4WD pusher with a low hinged wedge that drops to the floor whichever way up it lands.',
  },
};

// Ready-made robots. Anyone can fight with these straight away, or copy one and change parts.
export const PREBUILTS = [
  { id: 'fang', name: 'FANG', layout: 'bar', drive: { motor: 'mm-hp-30', wheels: 'rub-60', esc: 'dual-5a' },
    weapon: { motor: '2205-2300', esc: 'bl-30a', mat: 'steel', size: 160, thick: 4, ratio: 1 }, battery: '2s-650',
    armor: { plates: ['pc', 2], front: ['ti', 2], back: ['al', 3], sides: ['ti', 2] } },
  { id: 'thumper', name: 'THUMPER', layout: 'drum', drive: { motor: 'mm-hp-30', wheels: 'rub-60', esc: 'dual-5a' },
    weapon: { motor: '2204-2300', esc: 'bl-30a', mat: 'al', size: 54, thick: 72, wall: 2.5, ratio: 0.5 }, battery: '2s-650',
    armor: { plates: ['pc', 2], front: ['al', 2], back: ['al', 2], sides: ['ti', 1.5] } },
  { id: 'doorstop', name: 'DOORSTOP', layout: 'wedge', drive: { motor: 'mm-hp-50', wheels: 'rub-60', esc: 'dual-5a' },
    weapon: null, battery: '2s-650',
    armor: { plates: ['ti', 1.5], front: ['hardox', 2], back: ['ti', 2], sides: ['ti', 2] } },
];

export const clone = (b) => JSON.parse(JSON.stringify(b));

// everything with a mass, its position and its price
function inventory(b) {
  const L = LAYOUTS[b.layout], items = [];
  const add = (name, g, usd, pos, cat) => items.push({ name, g, usd, pos, cat });
  const dm = byId(DRIVE_MOTORS, b.drive.motor), wh = byId(WHEELS, b.drive.wheels), de = byId(DRIVE_ESCS, b.drive.esc);
  const bat = byId(BATTERIES, b.battery);
  for (const [x, z] of L.wheels) { add(dm.name, dm.g, dm.usd, [x, 0, z * 0.7], 'drive'); add(wh.name, wh.g, wh.usd, [x, 0, z], 'drive'); }
  add(de.name, de.g, de.usd, L.esc, 'drive');
  add(bat.name, bat.g, bat.usd, L.battery, 'power');
  add(RECEIVER.name, RECEIVER.g, RECEIVER.usd, L.rx, 'power');
  add('FRAME HARDWARE (SCREWS, STANDOFFS, AXLES)', L.frameG, 6, L.core.c, 'frame');
  // armor
  const h = L.core.h, cx = L.core.c[0];
  const faces = faceGeom(b);
  for (const g of FACE_GROUPS) {
    const [mid, t] = b.armor[g], m = byId(MATERIALS, mid);
    for (const f of faces[g]) add(m.name + ' ' + t + ' mm (' + f.label + ')', f.cm2 * t / 10 * m.rho, f.cm2 * t * m.usd / 100, f.pos, 'armor');
  }
  // weapon
  if (L.weapon && b.weapon) {
    const w = weaponGeom(b), wm = byId(WEAPON_MOTORS, b.weapon.motor), we = byId(WEAPON_ESCS, b.weapon.esc);
    add(w.label, w.g, w.usd, w.c, 'weapon');
    add(wm.name, wm.g, wm.usd, L.wmotor || w.c, 'weapon');
    add(we.name, we.g, we.usd, L.esc, 'weapon');
    if (b.weapon.ratio !== 1) add('BELT + PULLEYS', 4, 5, L.wmotor || w.c, 'weapon');
  }
  return items;
}
function faceGeom(b) {
  const L = LAYOUTS[b.layout], [hx, hy, hz] = L.core.h, cx = L.core.c[0];
  const cm2 = (a, c) => a * c * 1e4;
  const out = {
    plates: [{ label: 'TOP', cm2: cm2(2 * hx, 2 * hz), pos: [cx, hy, 0] }, { label: 'BOTTOM', cm2: cm2(2 * hx, 2 * hz), pos: [cx, -hy, 0] }],
    front: [{ label: 'FRONT', cm2: cm2(2 * hy, 2 * hz), pos: [cx + hx, 0, 0] }],
    back: [{ label: 'BACK', cm2: cm2(2 * hy, 2 * hz), pos: [cx - hx, 0, 0] }],
    sides: [],
  };
  if (L.rails) for (const s of [-1, 1]) out.sides.push({ label: s < 0 ? 'LEFT' : 'RIGHT', cm2: cm2(2 * L.rails.h[0], 2 * L.rails.h[1]), pos: [L.rails.x, 0, s * L.rails.z] });
  else for (const s of [-1, 1]) out.sides.push({ label: s < 0 ? 'LEFT' : 'RIGHT', cm2: cm2(2 * hx, 2 * hy), pos: [cx, 0, s * hz] });
  if (L.hinge) { const wr = byId(WHEELS, b.drive.wheels).d / 2000; const len = Math.hypot(L.tipX - L.hinge[0], wr - 0.003 - L.hinge[1]); out.front.push({ label: 'WEDGE', cm2: cm2(len, 2 * hz), pos: [(L.hinge[0] + L.tipX) / 2, -0.024, 0] }); }
  return out;
}
function weaponGeom(b) {
  const L = LAYOUTS[b.layout], W = b.weapon, m = byId(WEAPON_MATS, W.mat);
  if (L.weapon === 'hspin') {
    const len = W.size / 1000, wid = 0.02, t = W.thick / 1000;
    const g = len * wid * t * 1e6 * m.rho;
    const r = len / 2;
    // keep the sweep clear of our own wheels
    const wr = byId(WHEELS, b.drive.wheels).d / 2000, wz = Math.abs(L.wheels[0][1]), front = L.wheels[0][0] + wr + 0.004;
    const cx = Math.max(0.06, r > wz ? front + Math.sqrt(r * r - wz * wz) : 0.06);
    return { type: 'hspin', label: m.name + ' BAR ' + W.size + ' x 20 x ' + W.thick + ' mm', g, usd: 4 + g * 0.02 * m.usd * 10, c: [cx, 0, 0], r, hh: Math.max(0.002, t / 2), I: (g / 1000) * len * len / 12, len, thick: t };
  }
  const D = W.size / 1000, wdt = W.thick / 1000, wall = (W.wall || 2.5) / 1000;
  const shell = Math.PI * D * wdt * wall * 1e6 * m.rho, teeth = 16;
  const g = shell + teeth, r = D / 2;
  return { type: 'drum', label: m.name + ' DRUM ' + W.size + ' x ' + W.thick + ' mm, ' + (W.wall || 2.5) + ' mm WALL + 2 STEEL TEETH', g, usd: 6 + g * 0.02 * m.usd * 10, c: [0.051 + r, 0, 0], r, hh: wdt / 2, I: (shell / 1000) * r * r * 0.9 + (teeth / 1000) * r * r, width: wdt };
}

// ------------------------------------------------------------------ numbers for the garage
export function analyze(b) {
  const L = LAYOUTS[b.layout], items = inventory(b);
  const g = items.reduce((a, x) => a + x.g, 0), usd = items.reduce((a, x) => a + x.usd, 0);
  const dm = byId(DRIVE_MOTORS, b.drive.motor), wh = byId(WHEELS, b.drive.wheels), de = byId(DRIVE_ESCS, b.drive.esc), bat = byId(BATTERIES, b.battery);
  const V = bat.s * 3.85, n = L.wheels.length, perSide = n / 2;
  const K = dm.v / RPM(dm.rpm), R = dm.v / dm.stall, r = wh.d / 2000;
  const speed = (V / K) * r;
  const stallI = V / R, motorI = Math.min(stallI, de.amps * 1.5 / perSide);
  const pushMotors = n * K * motorI * dm.eta / r, grip = wh.mu * (g / 1000) * 9.81;
  const push = Math.min(pushMotors, grip);
  const W = [], warn = (t, lvl = 'warn') => W.push({ t, lvl });
  if (g > CLASS_G) warn(`OVERWEIGHT by ${Math.round(g - CLASS_G)} g. The limit is ${CLASS_G} g.`, 'bad');
  const over = V / dm.v;
  if (over > 1.6) warn(`Drive motors run at ${over.toFixed(1)}× their rated voltage: fast, but they will cook when you push.`);
  if (stallI * perSide > de.amps * 1.3) warn(`Pushing at stall pulls ${(stallI * perSide).toFixed(1)} A per side; the ${de.amps} A drive ESC will get hot and can burn out.`);
  if (pushMotors < grip * 0.6) warn('Weak drive: the motors can’t spin the wheels on the floor, so you will lose pushing matches.', 'info');
  const out = { g: Math.round(g), usd: Math.round(usd), speed, push, items, V, warnings: W, ok: g <= CLASS_G };
  let peak = n * Math.min(stallI, de.amps * 1.5 / perSide) * 0.5;
  if (L.weapon && b.weapon) {
    const wg = weaponGeom(b), wm = byId(WEAPON_MOTORS, b.weapon.motor), we = byId(WEAPON_ESCS, b.weapon.esc);
    const Kw = 60 / (2 * Math.PI * wm.kv) * b.weapon.ratio, Rw = wm.rm + we.rOn;
    const wFree = V / Kw, wTop = wFree * 0.95;
    const Ilim = Math.min(we.amps * 1.25, V / Rw);
    const E = 0.5 * wg.I * wTop * wTop, tip = wTop * wg.r;
    const T = Kw * Ilim * 0.88, spin = wg.I * wTop * 0.9 / Math.max(1e-6, T - 0.004);
    Object.assign(out, { E, tip, rpm: wTop * 60 / (2 * Math.PI), spin, Ilim, weaponG: wg.g });
    peak += Ilim;
    if (Ilim > wm.imax * 1.5) warn(`Spin-up pulls ${Math.round(Ilim)} A through a ${wm.imax} A motor: it will heat fast. Space out your spin-ups.`);
    if (V / Rw > we.amps * 2.5) warn(`The ${we.amps} A ESC limits spin-up current (${Math.round(Ilim)} A of a possible ${Math.round(V / Rw)} A): slower spin-up, and the ESC runs hot.`, 'info');
    if (tip > 140) warn(`Tip speed ${Math.round(tip)} m/s is very high: tiny bites, glancing hits. Many builders aim for 60–100 m/s.`, 'info');
    if (spin > 3) warn(`Spin-up takes ${spin.toFixed(1)} s. Too slow to recover between hits.`);
    if (b.layout === 'drum' && wg.r > r - 0.0015) warn('The drum is bigger than the wheels: it will scrape the floor.', 'bad');
    if (b.layout === 'bar' && b.weapon.size > CUBE_MM) warn(`The bar is ${b.weapon.size} mm: the robot won’t fit the ${CUBE_MM} mm cube.`, 'bad');
    if (b.layout === 'drum' && b.weapon.thick > 100) warn('Drum too wide for the frame (max 100 mm).', 'bad');
  }
  const maxBat = bat.mah / 1000 * bat.c;
  if (peak > maxBat * 0.9) warn(`Peak current ~${Math.round(peak)} A is near the battery limit (${Math.round(maxBat)} A): the voltage will sag hard and the pack will heat.`);
  const avgI = 1.2 + n * 0.35 + (L.weapon && b.weapon ? 4 : 0);
  out.minutes = (bat.mah / 1000) / avgI * 60;
  if (out.minutes < 3) warn(`Battery may last only ~${out.minutes.toFixed(1)} min of hard driving. A fight is 3 min.`);
  out.ok = out.ok && !W.some((w) => w.lvl === 'bad');
  out.armorJ = 0;
  const faces = faceGeom(b);
  out.armor = {};
  for (const grp of FACE_GROUPS) { const [mid, t] = b.armor[grp], m = byId(MATERIALS, mid); out.armor[grp] = Math.round(faces[grp].reduce((a, f) => a + f.cm2 * t * m.tough * ARMOR_K, 0) / faces[grp].length); out.armorJ += out.armor[grp] * faces[grp].length; }
  out.armorJ = Math.round(out.armorJ);
  return out;
}

// ------------------------------------------------------------------ build -> physical design for the simulation
export function compile(b) {
  const L = LAYOUTS[b.layout], items = inventory(b);
  const g = items.reduce((a, x) => a + x.g, 0);
  // centre of mass (x only; the layouts are near-symmetric left/right)
  const comX = items.reduce((a, x) => a + x.g * x.pos[0], 0) / g;
  const X = (p) => [p[0] - comX, p[1], p[2]];
  const dm = byId(DRIVE_MOTORS, b.drive.motor), wh = byId(WHEELS, b.drive.wheels), de = byId(DRIVE_ESCS, b.drive.esc), bat = byId(BATTERIES, b.battery);
  const r = wh.d / 2000, n = L.wheels.length;
  const faces = faceGeom(b), armor = {};
  const J = (grp, i = 0) => { const [mid, t] = b.armor[grp], m = byId(MATERIALS, mid), f = faces[grp][i]; return f.cm2 * t * m.tough * ARMOR_K; };
  armor.top = J('plates', 0); armor.bottom = J('plates', 1); armor.front = J('front'); armor.back = J('back'); armor.left = J('sides', 0); armor.right = J('sides', 1);
  const mats = {}; for (const grp of FACE_GROUPS) mats[grp] = b.armor[grp][0];
  const shapes = [{ type: 'box', tag: 'chassis', c: X(L.core.c), h: L.core.h, mu: 0.32, e: 0.15 }];
  if (L.rails) for (const s of [-1, 1]) shapes.push({ type: 'box', tag: 'rail', c: X([L.rails.x, 0, s * L.rails.z]), h: L.rails.h, mu: 0.32, e: 0.2 });
  const d = {
    key: b.id || 'custom', name: (b.name || 'ROBOT').toUpperCase().slice(0, 14), weaponName: L.weaponName, layout: b.layout,
    mass: g / 1000, dims: [0.17, 0.044, 0.15], shapes,
    wheels: L.wheels.map(([x, z]) => ({ id: (z < 0 ? 'L' : 'R') + (n > 2 ? (x > 0 ? 'F' : 'R') : ''), hub: X([x, 0, z]) })),
    wheelR: r, wheelW: wh.w / 1000, mu: wh.mu,
    drive: { K: dm.v / RPM(dm.rpm), R: dm.v / dm.stall, eta: dm.eta, Imax: Math.min(dm.v / dm.stall * 2.2, de.amps * 1.5 / (n / 2)), C: dm.g * 0.55, G: 0.055 + dm.g * 0.0008 },
    esc: { amps: de.amps, rOn: de.rOn, perSide: n / 2 },
    battery: { cells: bat.s, ah: bat.mah / 1000, R: bat.r, C: bat.g * 0.8, G: 0.12 + bat.g * 0.002, maxA: bat.mah / 1000 * bat.c },
    armor, parts: { battery: X(L.battery), rx: X(L.rx) }, mats, color: '#c9ced6',
    blurb: L.blurb,
  };
  if (L.weapon && b.weapon) {
    const wg = weaponGeom(b), wm = byId(WEAPON_MOTORS, b.weapon.motor), we = byId(WEAPON_ESCS, b.weapon.esc);
    const Kw = 60 / (2 * Math.PI * wm.kv) * b.weapon.ratio;
    shapes.push({ type: 'cyl', tag: 'weapon', c: X(wg.c), axis: wg.type === 'hspin' ? 'y' : 'z', r: wg.r, hh: wg.hh, mu: 0.3, e: 0.2 });
    d.weapon = { type: wg.type, c: X(wg.c), axis: wg.type === 'hspin' ? [0, 1, 0] : [0, 0, 1], r: wg.r, I: wg.I, K: Kw, R: wm.rm + we.rOn, Ilim: we.amps * 1.25, eta: 0.88, teeth: 2,
      C: wm.g * 0.5, G: 0.12 + wm.g * 0.005, imax: wm.imax, esc: { amps: we.amps, rOn: we.rOn }, len: wg.len, width: wg.width, thick: wg.thick, mat: b.weapon.mat, wFree: (bat.s * 3.7) / Kw };
    d.parts.wmotor = X(L.wmotor || wg.c);
  } else d.weapon = null;
  if (L.hinge) {
    shapes.push({ type: 'box', tag: 'wedge', c: [0, 0, 0], h: [0.033, 0.0025, L.core.h[2]], mu: 0.22, e: 0.1 });
    d.wedge = { hinge: [L.hinge[0] - comX, L.hinge[1]], tip: [L.tipX - comX, r - 0.0028] };
  }
  return d;
}

// light sanity check for builds coming from the network or local storage
export function validBuild(b) {
  try {
    if (!b || !LAYOUTS[b.layout] || !b.drive || !b.armor) return false;
    for (const g of FACE_GROUPS) if (!Array.isArray(b.armor[g]) || !(b.armor[g][1] > 0 && b.armor[g][1] <= 10)) return false;
    if (LAYOUTS[b.layout].weapon && (!b.weapon || !(b.weapon.size > 0) || !(b.weapon.thick > 0) || !(b.weapon.ratio > 0))) return false;
    return analyze(b).ok;
  } catch (e) { return false; }
}
export { FACE_GROUPS };
