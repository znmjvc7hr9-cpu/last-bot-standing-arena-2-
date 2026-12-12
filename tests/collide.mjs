// Robots charge into each other from many angles (weapons on); they must never stay stuck inside each other. node tests/collide.mjs
// realistic: robots charge each other from many angles with weapons on; measure deep hull overlap afterwards
import { Match } from '../public/js/sim/match.js';
import { qaxis } from '../public/js/sim/math.js';
import { World } from '../public/js/sim/physics.js';
const probe = new World();
const depth = (A, B) => { const C = []; probe.hullContacts(A, B, C); return C.length ? Math.max(...C.map(c => c.depth)) : 0; };
let bad = 0, tot = 0;
for (const [a, b] of [['thumper', 'thumper'], ['thumper', 'fang'], ['fang', 'doorstop'], ['thumper', 'doorstop'], ['fang', 'fang']]) for (let k = 0; k < 8; k++) {
  const m = new Match({ robots: [a, b], intro: 0, seed: k + 1 }); m.rules = () => {};
  const A = m.robots[0], B = m.robots[1];
  const ang = k * 0.8;
  A.body.pos = { x: -0.3, y: 0.031, z: 0 }; B.body.pos = { x: 0.3 * Math.cos(ang) , y: 0.031, z: 0.3 * Math.sin(ang) };
  B.body.q = qaxis({ x: 0, y: 1, z: 0 }, Math.PI + ang + (k % 3 - 1) * 0.5);
  A.input.weapon = B.input.weapon = true;
  for (let i = 0; i < 240 * 1.5; i++) m.step();
  let deep = 0;
  for (let i = 0; i < 240 * 4; i++) { A.input.thr = i < 480 ? 1 : -1; B.input.thr = i < 480 ? 1 : -1; A.input.turn = (k % 2) * 0.5; m.step(); if (depth(A.body, B.body) > 0.012) deep++; }
  tot++; if (deep > 240 * 0.5) { bad++; console.log(a, b, k, 'deeply overlapped for', (deep / 240).toFixed(1), 's', 'ys', A.body.pos.y.toFixed(3), B.body.pos.y.toFixed(3)); }
}
console.log('stuck inside each other >0.5 s:', bad, 'of', tot);
