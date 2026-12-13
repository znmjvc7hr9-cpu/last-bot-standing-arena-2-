// Robot designs (500 g class, like Season 01 of the real challenge: 500 g, 20 x 20 x 20 cm).
// Units: metres, kilograms, seconds, volts, amps, °C. Body origin = centre of mass. +X forward, +Y up, +Z right.
// Every part is a real component with its own state: no hit points.
//   drive motor (per wheel): DC gearmotor, K [V·s/rad] at the wheel, R [ohm], efficiency, heat capacity C [J/K], cooling G [W/K]
//   weapon motor: brushless outrunner modelled as a DC motor at the weapon shaft, ESC current limit
//   battery: 2S LiPo, capacity [Ah], internal resistance [ohm]
//   armor: energy [J] each face can soak up before it is torn off
export const BATTERY_2S_650 = { cells: 2, ah: 0.65, R: 0.032, C: 30, G: 0.2 };

export const DESIGNS = {
  fang: {
    key: 'fang', name: 'FANG', weaponName: 'BAR SPINNER', blurb: 'Horizontal bar spinner. Huge hits to the side of anything that comes close. Spins up in about a second.',
    mass: 0.5, dims: [0.17, 0.044, 0.15],
    // 2WD balanced over the axle (centre of mass just ahead of the wheels), low-friction UHMW skids front and back
    shapes: [
      { type: 'box', tag: 'chassis', c: [0.01, 0, 0], h: [0.066, 0.021, 0.046], mu: 0.18, e: 0.15 },
      { type: 'box', tag: 'rail', c: [0.0, 0, -0.071], h: [0.05, 0.015, 0.004], mu: 0.2, e: 0.2 },
      { type: 'box', tag: 'rail', c: [0.0, 0, 0.071], h: [0.05, 0.015, 0.004], mu: 0.2, e: 0.2 },
      { type: 'cyl', tag: 'weapon', c: [0.085, 0, 0], axis: 'y', r: 0.085, hh: 0.004, mu: 0.3, e: 0.2 },
    ],
    wheels: [
      { id: 'L', hub: [-0.012, 0, -0.058] },
      { id: 'R', hub: [-0.012, 0, 0.058] },
    ],
    wheelR: 0.03, wheelW: 0.018,
    drive: { K: 0.159, R: 2.9, eta: 0.68, Imax: 4, C: 8, G: 0.07 },          // high-power micro gearmotors ~360 rpm at 6 V: about 1.5 m/s
    yawMax: 3.8,
    weapon: { type: 'hspin', c: [0.085, 0, 0], axis: [0, 1, 0], r: 0.085, I: 1.8e-4, wFree: 800, R: 0.12, Ilim: 14, eta: 0.88, teeth: 2, C: 12, G: 0.25, len: 0.17 },   // 14 A ESC: gentle spin-up
    armor: { front: 32, back: 38, left: 40, right: 40, top: 28, bottom: 25 },
    panels: { top: { mat: 'pc', t: 3 }, bottom: { mat: 'ti', t: 1.5 }, front: { mat: 'hardox', t: 2 }, back: { mat: 'al', t: 3 }, left: { mat: 'ti', t: 2 }, right: { mat: 'ti', t: 2 } },
    frame: { mat: 'al', name: 'ALUMINIUM FRAME', tough: 160, crackE: 30 },
    parts: { battery: [-0.035, 0, 0], rx: [0.015, 0, 0.022], wmotor: [0.085, 0, 0] },
    color: '#c9ced6',
  },
  thumper: {
    key: 'thumper', name: 'THUMPER', weaponName: 'DRUM', blurb: 'Vertical drum. Hits low and throws robots up and over. Reverses the drum by itself when flipped.',
    mass: 0.5, dims: [0.17, 0.044, 0.15],
    shapes: [
      { type: 'box', tag: 'chassis', c: [-0.022, 0, 0], h: [0.06, 0.021, 0.04], mu: 0.32, e: 0.15 },
      { type: 'box', tag: 'rail', c: [-0.008, 0, -0.07], h: [0.07, 0.015, 0.004], mu: 0.32, e: 0.2 },
      { type: 'box', tag: 'rail', c: [-0.008, 0, 0.07], h: [0.07, 0.015, 0.004], mu: 0.32, e: 0.2 },
      { type: 'cyl', tag: 'weapon', c: [0.078, 0, 0], axis: 'z', r: 0.027, hh: 0.036, mu: 0.3, e: 0.2 },
    ],
    wheels: [
      { id: 'LF', hub: [0.03, 0, -0.056] }, { id: 'LR', hub: [-0.05, 0, -0.056] },
      { id: 'RF', hub: [0.03, 0, 0.056] }, { id: 'RR', hub: [-0.05, 0, 0.056] },
    ],
    wheelR: 0.03, wheelW: 0.016,
    drive: { K: 0.159, R: 3.75, eta: 0.65, Imax: 3, C: 6, G: 0.06 },
    yawMax: 3.5,
    weapon: { type: 'drum', c: [0.078, 0, 0], axis: [0, 0, 1], r: 0.027, I: 3.3e-5, wFree: 1900, R: 0.07, Ilim: 25, eta: 0.88, teeth: 2, C: 12, G: 0.25, width: 0.072 },
    armor: { front: 45, back: 38, left: 38, right: 38, top: 28, bottom: 25 },
    panels: { top: { mat: 'pc', t: 3 }, bottom: { mat: 'ti', t: 1.5 }, front: { mat: 'al', t: 3 }, back: { mat: 'al', t: 2 }, left: { mat: 'ti', t: 1.5 }, right: { mat: 'ti', t: 1.5 } },
    frame: { mat: 'al', name: 'ALUMINIUM FRAME', tough: 150, crackE: 28 },
    parts: { battery: [-0.055, 0, 0], rx: [-0.02, 0, 0.02], wmotor: [0.02, 0, 0] },
    color: '#c9ced6',
  },
  doorstop: {
    key: 'doorstop', name: 'DOORSTOP', weaponName: 'FLIPPER', blurb: 'Strong 4WD pusher with thick armor. The low wedge drops to the floor either way up; press the weapon button and it fires up to throw robots over.',
    mass: 0.5, dims: [0.175, 0.044, 0.124],
    shapes: [
      { type: 'box', tag: 'chassis', c: [-0.015, 0, 0], h: [0.062, 0.021, 0.062], mu: 0.32, e: 0.12 },
      { type: 'box', tag: 'wedge', c: [0, 0, 0], h: [0.033, 0.0025, 0.062], mu: 0.22, e: 0.1 },
    ],
    wedge: { hinge: [0.047, 0.0185], tip: [0.11, 0.0272], lift: { max: 1.35, speed: 52, torque: 16 } },  // flipper: brushless + linkage + spring, fires in ~0.03 s
    wheels: [
      { id: 'LF', hub: [0.03, 0, -0.048] }, { id: 'LR', hub: [-0.045, 0, -0.048] },
      { id: 'RF', hub: [0.03, 0, 0.048] }, { id: 'RR', hub: [-0.045, 0, 0.048] },
    ],
    wheelR: 0.03, wheelW: 0.016,
    drive: { K: 0.2, R: 3.2, eta: 0.65, Imax: 3, C: 7, G: 0.07 },            // slower, stronger gearmotors (~1.2 m/s)
    yawMax: 3.2,
    weapon: null,
    armor: { front: 130, back: 70, left: 85, right: 85, top: 55, bottom: 40 },
    panels: { top: { mat: 'ti', t: 1.5 }, bottom: { mat: 'ti', t: 1.5 }, front: { mat: 'hardox', t: 2.5 }, back: { mat: 'ti', t: 2 }, left: { mat: 'ti', t: 2 }, right: { mat: 'ti', t: 2 } },
    frame: { mat: 'ti', name: 'TITANIUM FRAME', tough: 220, crackE: 40 },
    innerTough: 1.9,                     // a pusher's insides sit in a stiff box on rubber mounts: hits shake them less
    parts: { battery: [-0.045, 0, 0], rx: [-0.01, 0, 0.025] },
    color: '#c9ced6',
  },
};
for (const k in DESIGNS) DESIGNS[k].set = 1;

// ---------------- SET 2: GARAGE BUILDS — 3D-printed (PLA / TPU), lighter armor, lots of bits that snap off.
// Same proven layouts as set 1, built the cheap way. PLA is brittle: it cracks and shatters into chunks.
// bits: small parts with no structural job (guards, pods, masts, fins, bumpers). J = energy they take before
// they break off. They don't collide (too small to matter); once off they fly as debris.
const clone = (o) => JSON.parse(JSON.stringify(o));
function garage(base, o) { const d = clone(DESIGNS[base]); Object.assign(d, o); d.set = 2; d.style = 'printed'; return d; }
DESIGNS.shredder = garage('fang', {
  key: 'shredder', name: 'SHREDDER', weaponName: 'BAR SPINNER',
  blurb: 'Printed bar spinner: same bite as FANG, but PLA plates crack and shatter and bits fly off with every hit.',
  armor: { front: 22, back: 24, left: 26, right: 26, top: 18, bottom: 18 },
  panels: { top: { mat: 'pla', t: 3 }, bottom: { mat: 'pla', t: 3 }, front: { mat: 'tpu', t: 4 }, back: { mat: 'pla', t: 3 }, left: { mat: 'tpu', t: 4 }, right: { mat: 'tpu', t: 4 } },
  frame: { mat: 'pla', name: 'PRINTED FRAME', tough: 70, crackE: 14 },
  bits: [
    { id: 'guardL', name: 'LEFT WHEEL GUARD', box: [0.07, 0.006, 0.022], c: [-0.012, 0.036, -0.06], mat: 'tpu', J: 7 },
    { id: 'guardR', name: 'RIGHT WHEEL GUARD', box: [0.07, 0.006, 0.022], c: [-0.012, 0.036, 0.06], mat: 'tpu', J: 7 },
    { id: 'fin', name: 'TOP FIN', box: [0.05, 0.02, 0.004], c: [-0.03, 0.031, 0], mat: 'pla', J: 4 },
    { id: 'pod', name: 'SWITCH POD', box: [0.035, 0.012, 0.028], c: [-0.035, 0.027, -0.022], mat: 'pla', J: 5 },
    { id: 'mast', name: 'ANTENNA MAST', cyl: [0.0025, 0.05], c: [-0.045, 0.046, 0.03], mat: 'pla', J: 2 },
    { id: 'bumper', name: 'REAR BUMPER', box: [0.008, 0.03, 0.1], c: [-0.062, 0, 0], mat: 'tpu', J: 9 },
  ],
});
DESIGNS.rattle = garage('thumper', {
  key: 'rattle', name: 'RATTLE', weaponName: 'DRUM',
  blurb: 'Printed drum with fans, lights and wheel guards bolted on. Throws robots, then sheds parts like confetti.',
  armor: { front: 28, back: 24, left: 24, right: 24, top: 18, bottom: 18 },
  panels: { top: { mat: 'pla', t: 3 }, bottom: { mat: 'pla', t: 3 }, front: { mat: 'pla', t: 4 }, back: { mat: 'pla', t: 3 }, left: { mat: 'tpu', t: 3 }, right: { mat: 'tpu', t: 3 } },
  frame: { mat: 'pla', name: 'PRINTED FRAME', tough: 65, crackE: 14 },
  bits: [
    { id: 'fan', name: 'COOLING FAN', cyl: [0.012, 0.006], c: [-0.045, 0.026, 0], mat: 'pla', J: 3 },
    { id: 'led', name: 'LED BAR', box: [0.03, 0.005, 0.006], c: [-0.01, 0.025, 0.025], mat: 'pla', J: 2 },
    { id: 'gFL', name: 'FRONT LEFT GUARD', box: [0.05, 0.006, 0.02], c: [0.03, 0.036, -0.056], mat: 'tpu', J: 6 },
    { id: 'gFR', name: 'FRONT RIGHT GUARD', box: [0.05, 0.006, 0.02], c: [0.03, 0.036, 0.056], mat: 'tpu', J: 6 },
    { id: 'gRL', name: 'REAR LEFT GUARD', box: [0.05, 0.006, 0.02], c: [-0.05, 0.036, -0.056], mat: 'tpu', J: 6 },
    { id: 'gRR', name: 'REAR RIGHT GUARD', box: [0.05, 0.006, 0.02], c: [-0.05, 0.036, 0.056], mat: 'tpu', J: 6 },
    { id: 'mast', name: 'ANTENNA MAST', cyl: [0.0025, 0.05], c: [-0.065, 0.046, -0.02], mat: 'pla', J: 2 },
  ],
});
DESIGNS.scrapper = garage('doorstop', {
  key: 'scrapper', name: 'SCRAPPER', weaponName: 'FLIPPER',
  blurb: 'Printed flipper with skirts, horns and a roll bar. Flips hard, but its PLA shell breaks up under spinner hits.',
  armor: { front: 60, back: 36, left: 40, right: 40, top: 26, bottom: 22 },
  panels: { top: { mat: 'pla', t: 3 }, bottom: { mat: 'pla', t: 3 }, front: { mat: 'hardox', t: 2 }, back: { mat: 'pla', t: 3 }, left: { mat: 'pla', t: 4 }, right: { mat: 'pla', t: 4 } },
  frame: { mat: 'pla', name: 'PRINTED FRAME', tough: 80, crackE: 16 },
  innerTough: 1.7,
  bits: [
    { id: 'skirtL', name: 'LEFT SKIRT', box: [0.1, 0.012, 0.004], c: [-0.015, -0.017, -0.066], mat: 'tpu', J: 7 },
    { id: 'skirtR', name: 'RIGHT SKIRT', box: [0.1, 0.012, 0.004], c: [-0.015, -0.017, 0.066], mat: 'tpu', J: 7 },
    { id: 'roll', name: 'ROLL BAR', box: [0.006, 0.02, 0.11], c: [-0.05, 0.031, 0], mat: 'pla', J: 7 },
    { id: 'hornL', name: 'LEFT HORN', box: [0.026, 0.006, 0.006], c: [0.06, 0.004, -0.056], mat: 'pla', J: 4 },
    { id: 'hornR', name: 'RIGHT HORN', box: [0.026, 0.006, 0.006], c: [0.06, 0.004, 0.056], mat: 'pla', J: 4 },
    { id: 'bumper', name: 'REAR BUMPER', box: [0.008, 0.03, 0.12], c: [-0.08, 0, 0], mat: 'tpu', J: 9 },
    { id: 'mast', name: 'ANTENNA MAST', cyl: [0.0025, 0.05], c: [-0.06, 0.046, 0.035], mat: 'pla', J: 2 },
  ],
});
export const DESIGN_KEYS = Object.keys(DESIGNS);

export const ARENA = { half: 1.2, wall: 0.6, roof: 0.8 };
// Arenas: the same 2.4 m box, different hazards (hazards.js). saws: [x, z] slots; sawCycle s, sawUp = share of
// the cycle a saw is up; hammer: at the wall z = side·A; pit: centre, half size, opens at fight time `at` s.
export const ARENAS = {
  box: { name: 'THE BOX', blurb: 'Steel floor, steel walls. Nothing but you and them.' },
  ramps: { name: 'KICK RAMPS', blurb: '45° ramps along every wall: robots driven into them ride up and flip.', ramps: true },
  saws: { name: 'SAW FLOOR', blurb: 'Four saws pop out of the floor every few seconds. Push them over one.', saws: [[-0.42, -0.5], [0.42, 0.5], [-0.42, 0.5], [0.42, -0.5]], sawCycle: 4.5, sawUp: 0.3 },
  hammer: { name: 'THE HAMMER', blurb: 'A hammer at the far wall slams anything that stops under it. Two saws in front of it.', hammer: { side: -1 }, saws: [[-0.5, -0.45], [0.5, -0.45]], sawCycle: 5, sawUp: 0.3 },
  pit: { name: 'THE PIT', blurb: 'The pit opens at 0:45. Push them in: it’s an instant knockout. Kick ramps all round.', pit: { x: 0.62, z: 0.62, h: 0.17, at: 45 }, ramps: true },
  chaos: { name: 'CHAOS', blurb: 'Ramps, saws, the hammer and the pit (opens at 1:00). Good luck.', ramps: true, saws: [[-0.5, 0.55], [0.5, 0.0]], sawCycle: 4, sawUp: 0.3, hammer: { side: -1, x: -0.4 }, pit: { x: 0.62, z: 0.62, h: 0.16, at: 60 } },
};
export const ARENA_KEYS = Object.keys(ARENAS);      // 2.4 x 2.4 m box, polycarbonate walls with a steel kick plate
export const FIGHT_TIME = 180;                                 // seconds; then the judges decide
export const COUNT_OUT = 10;                                   // the one rule: 10 s unable to move under control = out
