// GARAGE: your own robot, built from a short list of real-world parts on one of three proven frames.
// Hard limits: 500 g (the class) and a parts budget. Everything good costs weight or money (or both),
// so you can't take the best of everything: thick titanium everywhere is far over the weight limit,
// the big weapon motor needs the big ESC, 3S makes everything faster and hotter, and so on.
// build -> design (the same format as designs.js), so the simulation, renderer and x-ray need no changes.
import { DESIGNS, BATTERY_2S_650 } from './designs.js';

export const MAX_G = 500;
export const BUDGET = 260;           // $ for parts

// armor materials: density g/cm3, price $/cm3, strength per mm (relative to aluminium), allowed thicknesses
export const MATERIALS = {
  pla: { name: 'PLA (3D PRINT)', rho: 1.24, usd: 0.06, str: 0.45, t: [2, 3, 4, 5, 6] },
  tpu: { name: 'TPU (FLEXIBLE PRINT)', rho: 1.21, usd: 0.12, str: 0.55, t: [2, 3, 4, 5, 6] },
  pc: { name: 'POLYCARBONATE', rho: 1.2, usd: 0.15, str: 0.6, t: [2, 3, 4, 5] },
  uhmw: { name: 'UHMW PLASTIC', rho: 0.94, usd: 0.12, str: 0.55, t: [3, 4, 5, 6] },
  al: { name: 'ALUMINIUM 6061', rho: 2.7, usd: 0.35, str: 1.0, t: [1, 1.5, 2, 3, 4] },
  ti: { name: 'TITANIUM GR5', rho: 4.43, usd: 2.4, str: 1.7, t: [1, 1.5, 2, 2.5, 3] },
  hardox: { name: 'HARDOX STEEL', rho: 7.85, usd: 0.9, str: 2.2, t: [1, 1.5, 2, 2.5, 3] },
};
export const GROUPS = { plates: ['top', 'bottom'], front: ['front'], back: ['back'], sides: ['left', 'right'] };
export const GROUP_NAMES = { plates: 'TOP + BOTTOM PLATES', front: 'FRONT', back: 'BACK', sides: 'SIDES' };

export const FRAMES = {
  pla: { name: 'PRINTED FRAME (PLA)', g: -18, usd: 6, tough: 70, crackE: 14, note: 'Light and cheap. Cracks early.' },
  al: { name: 'ALUMINIUM FRAME', g: 0, usd: 30, tough: 155, crackE: 29, note: 'The standard.' },
  ti: { name: 'TITANIUM FRAME', g: 14, usd: 85, tough: 220, crackE: 40, note: 'Bends, rarely cracks. Heavy and expensive.' },
};
// drive gearmotors (one per wheel)
export const DRIVE = {
  econ: { name: 'N20 GEARMOTORS (CHEAP)', g: 9, usd: 3, R: 1.5, Imax: 0.65, eta: 0.55, note: 'Weak, overheat when pushing.' },
  hp: { name: 'MICRO METAL HP', g: 10, usd: 14, R: 1, Imax: 1, eta: 1, note: 'Good all-round motors.' },
  hpcb: { name: 'MICRO METAL HPCB (CARBON BRUSH)', g: 11, usd: 22, R: 0.75, Imax: 1.4, eta: 1.08, note: 'Strongest, take abuse.' },
};
export const GEAR = {
  speed: { name: 'FAST (LOW GEARING)', K: 0.8 },
  bal: { name: 'BALANCED', K: 1 },
  torque: { name: 'PUSHY (HIGH GEARING)', K: 1.25 },
};
export const BATTERIES = {
  '2s450': { name: '2S 450 mAh LIPO', g: 26, usd: 9, b: { cells: 2, ah: 0.45, R: 0.045, C: 21, G: 0.16 } },
  '2s650': { name: '2S 650 mAh LIPO', g: 36, usd: 12, b: BATTERY_2S_650 },
  '2s850': { name: '2S 850 mAh LIPO', g: 47, usd: 15, b: { cells: 2, ah: 0.85, R: 0.026, C: 39, G: 0.24 } },
  '3s450': { name: '3S 450 mAh LIPO', g: 40, usd: 19, b: { cells: 3, ah: 0.45, R: 0.05, C: 30, G: 0.22 } },
};
// weapon motors (spinners): free speed on 2S at the weapon, resistance, grams, $
export const WMOTOR = {
  s: { name: '2204 OUTRUNNER (SMALL)', g: 18, usd: 12, w: 0.85, R: 1.25, note: 'Light. Slower spin-up.' },
  m: { name: '2205 OUTRUNNER', g: 25, usd: 16, w: 1, R: 1, note: 'The standard.' },
  l: { name: '2207 OUTRUNNER (BIG)', g: 34, usd: 23, w: 1.1, R: 0.75, note: 'Fast spin-up. Needs a big ESC.' },
};
export const WESC = {
  14: { name: '14 A ESC', g: 6, usd: 8, Ilim: 14 },
  25: { name: '25 A ESC', g: 9, usd: 13, Ilim: 25 },
  35: { name: '35 A ESC', g: 13, usd: 19, Ilim: 35 },
};
// weapon size: bar length / drum diameter. Mass ~ size, inertia grows much faster.
export const WSIZE = {
  bar: { s: { name: '130 mm BAR', f: 130 / 170 }, m: { name: '150 mm BAR', f: 150 / 170 }, l: { name: '170 mm BAR', f: 1 } },
  drum: { s: { name: '44 mm DRUM', f: 44 / 54 }, m: { name: '50 mm DRUM', f: 50 / 54 }, l: { name: '54 mm DRUM', f: 1 } },
};
export const FLIP = {
  soft: { name: 'SPRING FLIPPER', g: 14, usd: 9, torque: 10, speed: 40, max: 1.15 },
  std: { name: 'SERVO-LINKAGE FLIPPER', g: 22, usd: 18, torque: 16, speed: 52, max: 1.35 },
  max: { name: 'BRUSHLESS FLIPPER', g: 34, usd: 32, torque: 22, speed: 60, max: 1.45 },
};
export const LAYOUTS = {
  bar: { base: 'fang', name: 'BAR SPINNER · 2WD', wG: 75, wUsd: 10 },
  drum: { base: 'thumper', name: 'DRUM · 4WD', wG: 62, wUsd: 14 },
  wedge: { base: 'doorstop', name: 'FLIPPER · 4WD', wG: 0, wUsd: 0 },
};
// the factory robots, as builds (also the starting point of every garage slot)
export const STOCK = {
  bar: { layout: 'bar', frame: 'al', drive: 'hp', gear: 'bal', battery: '2s650', wmotor: 'm', wesc: 14, wsize: 'l',
    armor: { plates: ['pc', 3], front: ['hardox', 2], back: ['al', 3], sides: ['ti', 2] } },
  drum: { layout: 'drum', frame: 'al', drive: 'hp', gear: 'bal', battery: '2s650', wmotor: 'm', wesc: 25, wsize: 'l',
    armor: { plates: ['pc', 3], front: ['al', 3], back: ['al', 2], sides: ['ti', 1.5] } },
  wedge: { layout: 'wedge', frame: 'al', drive: 'hp', gear: 'bal', battery: '2s650', flip: 'std',
    armor: { plates: ['ti', 1], front: ['hardox', 2], back: ['al', 2], sides: ['ti', 1.5] } },
};
export const clone = (o) => JSON.parse(JSON.stringify(o));

// face areas in cm2 from the frame geometry
function areas(d) {
  const ch = d.shapes.find((s) => s.tag === 'chassis'), rail = d.shapes.find((s) => s.tag === 'rail'), [hx, hy, hz] = ch.h;
  const a = (u, v) => u * v * 4e4;
  const side = rail ? a(rail.h[0], rail.h[1]) : a(hx, hy);
  const front = d.wedge ? a(0.033, hz) : a(hy, hz);
  return { top: a(hx, hz), bottom: a(hx, hz), front, back: a(hy, hz), left: side, right: side };
}
function armorOf(b) { const o = {}; for (const g in GROUPS) for (const f of GROUPS[g]) o[f] = { mat: b.armor[g][0], t: b.armor[g][1] }; return o; }
const MOT_PER = { bar: 2, drum: 4, wedge: 4 };
const COVER = 0.6;     // plates are pocketed / cut around wheels and switches: ~60 % of the bounding face

// everything the build weighs and costs, line by line
export function bill(b) {
  const L = LAYOUTS[b.layout], base = DESIGNS[L.base], A = areas(base), pan = armorOf(b), lines = [];
  const add = (name, g, usd, grp) => lines.push({ name, g, usd, grp });
  for (const g in GROUPS) {
    const [m, t] = b.armor[g], M = MATERIALS[m]; let gg = 0, uu = 0;
    for (const f of GROUPS[g]) { const cm3 = A[f] * COVER * t / 10; gg += cm3 * M.rho; uu += cm3 * M.usd; }
    add(`${GROUP_NAMES[g]}: ${M.name} ${t} mm`, gg, uu, 'armor');
  }
  const n = MOT_PER[b.layout], dm = DRIVE[b.drive];
  add(`${n}× ${dm.name}`, n * dm.g, n * dm.usd, 'drive');
  add(`${n}× WHEELS 60 mm + HUBS`, n * 8, n * 3, 'drive');
  add('DUAL DRIVE ESC', 8, 12, 'drive');
  const bt = BATTERIES[b.battery]; add(bt.name, bt.g, bt.usd, 'power');
  add('RECEIVER + SWITCH + WIRING', 18, 22, 'power');
  const fr = FRAMES[b.frame]; add(fr.name, 60 + fr.g, fr.usd, 'frame');
  if (b.layout === 'wedge') { const fl = FLIP[b.flip]; add(fl.name, fl.g, fl.usd, 'weapon'); add('HARDOX WEDGE HINGE', 12, 6, 'weapon'); }
  else {
    const sz = WSIZE[b.layout][b.wsize], wm = WMOTOR[b.wmotor], we = WESC[b.wesc];
    add(`STEEL ${sz.name}`, L.wG * sz.f, L.wUsd * sz.f, 'weapon');
    add(wm.name, wm.g, wm.usd, 'weapon'); add(we.name, we.g, we.usd, 'weapon');
    add('WEAPON BEARINGS + SHAFT', 10, 8, 'weapon');
  }
  return lines;
}
// the stock robot's own bill, used to calibrate "everything else" so stock builds weigh exactly 500 g
const etc = {};
function etcG(layout) { if (etc[layout] == null) etc[layout] = MAX_G - bill(STOCK[layout]).reduce((a, l) => a + l.g, 0); return etc[layout]; }

export function analyze(b) {
  const lines = bill(b), L = LAYOUTS[b.layout];
  const E = etcG(b.layout);
  lines.push({ name: 'SCREWS, STANDOFFS, AXLES, TYRES', g: E, usd: 10, grp: 'frame' });
  const g = lines.reduce((a, l) => a + l.g, 0), usd = lines.reduce((a, l) => a + l.usd, 0);
  const d = compile(b, true);
  const V = d.battery.cells * 3.8, speed = (V / d.drive.K) * d.wheelR * 0.94;
  const nW = d.wheels.length, push = Math.min(nW * d.drive.K * d.drive.Imax * d.drive.eta / d.wheelR, 0.9 * (g / 1000) * 9.81);
  let wpnE = 0, spin = 0;
  if (d.weapon) { const w = d.weapon.wFree * 0.95; wpnE = 0.5 * d.weapon.I * w * w; const K = (3.7 * d.battery.cells) / d.weapon.wFree; spin = d.weapon.I * w / (K * d.weapon.Ilim * 0.88 * 0.75); }
  const armorJ = Object.values(d.armor).reduce((a, x) => a + x, 0);
  const W = [], warn = (t, lvl = 'warn') => W.push({ t, lvl });
  if (g > MAX_G) warn(`${Math.round(g - MAX_G)} g OVER THE 500 g LIMIT`, 'bad');
  if (usd > BUDGET) warn(`$${Math.round(usd - BUDGET)} OVER BUDGET`, 'bad');
  if (b.layout !== 'wedge') {
    const wm = WMOTOR[b.wmotor];
    if (b.wmotor === 'l' && b.wesc === 14) warn('BIG MOTOR ON A 14 A ESC: SLOW SPIN-UP, ESC RUNS HOT');
    if (d.battery.cells === 3) warn('3S: FASTER WEAPON AND WHEELS, BUT MOTORS HEAT UP FAST');
    if (spin > 2.2) warn(`WEAPON TAKES ~${spin.toFixed(1)} s TO SPIN UP`);
    if (wm && b.wesc === 35 && b.battery === '2s450') warn('35 A FROM A 450 mAh PACK: BIG VOLTAGE SAG');
  }
  if (b.drive === 'econ') warn('CHEAP DRIVE MOTORS: THEY COOK IN PUSHING MATCHES');
  if (b.battery === '2s450') warn('SMALL PACK: MAY RUN FLAT BEFORE 3:00');
  return { g: Math.round(g), usd: Math.round(usd), ok: g <= MAX_G && usd <= BUDGET, lines, speed, push, wpnE, spin, armorJ: Math.round(armorJ), warnings: W, d };
}

// build -> design. Starts from the stock robot of that layout and changes what the parts change.
export function compile(b, quiet) {
  const L = LAYOUTS[b.layout], base = DESIGNS[L.base], d = clone(base), stock = STOCK[b.layout];
  delete d.set; delete d.bits;
  d.key = b.key || 'custom'; d.name = (b.name || 'MY ROBOT').toUpperCase().slice(0, 12); d.custom = true;
  d.blurb = 'Your own build.';
  // armor: same face, energy scales with thickness × strength
  const pan = armorOf(b), pan0 = base.panels;
  for (const f in pan) {
    const s = MATERIALS[pan[f].mat].str * pan[f].t, s0 = MATERIALS[pan0[f].mat].str * pan0[f].t;
    d.armor[f] = Math.max(6, Math.round(base.armor[f] * s / s0));
  }
  d.panels = pan;
  if (['pla', 'tpu'].includes(pan.top.mat)) d.style = 'printed'; else delete d.style;
  const fr = FRAMES[b.frame]; d.frame = { mat: b.frame, name: fr.name, tough: fr.tough, crackE: fr.crackE };
  // drive
  const dm = DRIVE[b.drive], gr = GEAR[b.gear];
  d.drive = { ...base.drive, K: base.drive.K * gr.K, R: base.drive.R * dm.R, Imax: base.drive.Imax * dm.Imax, eta: Math.min(0.75, base.drive.eta * dm.eta) };
  d.yawMax = base.yawMax / gr.K;
  d.battery = BATTERIES[b.battery].b;
  // weapon
  if (b.layout === 'wedge') { const fl = FLIP[b.flip]; d.wedge = { ...base.wedge, lift: { max: fl.max, speed: fl.speed, torque: fl.torque } }; }
  else {
    const sz = WSIZE[b.layout][b.wsize], wm = WMOTOR[b.wmotor], w = d.weapon, w0 = base.weapon, cells = d.battery.cells;
    w.wFree = Math.round(w0.wFree * wm.w * cells / 2);
    w.R = w0.R * wm.R; w.Ilim = WESC[b.wesc].Ilim;
    w.C = w0.C * (wm.g / 25); w.G = w0.G * (wm.g / 25);
    if (b.layout === 'bar') { w.r = w0.r * sz.f; w.len = w0.len * sz.f; w.I = w0.I * sz.f ** 3; w.c = [w.r, 0, 0]; }
    else { w.r = w0.r * sz.f; w.I = w0.I * sz.f ** 3; }
    const sh = d.shapes.find((s) => s.tag === 'weapon'); sh.r = w.r; sh.c = w.c.slice();
    if (d.parts.wmotor && b.layout === 'bar') d.parts.wmotor = w.c.slice();
  }
  if (!quiet) { const a = analyze(b); d.mass = Math.min(MAX_G, a.g) / 1000; }
  else d.mass = 0.5;
  return d;
}

export function validBuild(b) {
  try {
    if (!b || !LAYOUTS[b.layout] || !FRAMES[b.frame] || !DRIVE[b.drive] || !GEAR[b.gear] || !BATTERIES[b.battery]) return false;
    for (const g in GROUPS) { const a = b.armor && b.armor[g]; if (!a || !MATERIALS[a[0]] || !MATERIALS[a[0]].t.includes(a[1])) return false; }
    if (b.layout === 'wedge' ? !FLIP[b.flip] : !(WMOTOR[b.wmotor] && WESC[b.wesc] && WSIZE[b.layout][b.wsize])) return false;
    return analyze(b).ok;
  } catch (e) { return false; }
}
// register a build as a playable design under a key (garage slot or online player)
export function register(key, b) { DESIGNS[key] = compile({ ...b, key }); return DESIGNS[key]; }
