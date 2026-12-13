// Every build the garage accepts must also be accepted after saving (bug 13.12: a part turned 90° made it illegal). node tests/garage_valid.mjs
import * as GR from '../public/js/sim/garage.js';
const P = GR.PARTS; let R = 12345; const rnd = () => ((R = (R * 1664525 + 1013904223) >>> 0) / 4294967296);
const pick = (o) => { const k = Object.keys(o); return k[Math.floor(rnd() * k.length)]; };
let bad = 0, n = 0;
for (let t = 0; t < 4000; t++) {
  let b = GR.stock(['bar', 'drum', 'wedge'][Math.floor(rnd() * 3)]);
  for (let i = 0; i < 8; i++) {
    const w = Math.floor(rnd() * 12);
    if (w === 0) { const v = ['bar', 'drum', 'wedge'][Math.floor(rnd() * 3)]; if (v !== b.layout) b = { ...GR.stock(v), name: b.name, armor: b.armor }; }
    else if (w === 1) b.drive = pick(P.DRIVE_MOTORS); else if (w === 2) b.battery = pick(P.BATTERIES); else if (w === 3) b.frame = pick(GR.FRAMES);
    else if (w === 4) { const g = pick(GR.GROUPS), m = pick(GR.MATERIALS), ts = GR.MATERIALS[m].t; b.armor[g] = [m, ts[Math.floor(rnd() * ts.length)]]; }
    else if (w === 5 && b.layout !== 'wedge') b.wmotor = pick(P.WEAPON_MOTORS); else if (w === 6 && b.layout !== 'wedge') b.wesc = pick(P.WEAPON_ESCS);
    else if (w === 7) b.wheels = pick(P.WHEELS); else if (w === 8) b.desc = pick(P.DRIVE_ESCS);
    else if (w === 9 && b.layout === 'drum') b.drum.d = P.DRUM_D[Math.floor(rnd() * 4)];
    else if (w === 10 && b.layout !== 'wedge') b.belt = +pick(P.BELTS);
    GR.autoPlace(b);
  }
  const a = GR.analyze(b);
  if (!a.ok) continue;
  n++;
  const saved = JSON.parse(JSON.stringify({ ...GR.clone(b), name: 'X' }));
  if (!GR.validBuild(saved)) { bad++; if (bad < 4) { console.log('MISMATCH', JSON.stringify(saved)); console.log('  shape', GR.validShape(saved), 'analyze', GR.analyze(saved).ok, GR.analyze(saved).warnings.map((w) => w.t)); } }
}
console.log('legal builds', n, 'rejected after save', bad);
