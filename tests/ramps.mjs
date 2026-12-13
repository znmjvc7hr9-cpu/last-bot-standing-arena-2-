// Kick ramps: robots driven into the walls must not end up standing on their ends against the wall.
// Counts every time a robot sits near a wall tipped more than 50° for 3 s or longer. node tests/ramps.mjs [fights]
import { Match } from '../public/js/sim/match.js';
import { Bot } from '../public/js/sim/ai.js';
import { ARENA } from '../public/js/sim/designs.js';
const N = +(process.argv[2] || 12), A = ARENA.half, keys = ['fang', 'thumper', 'doorstop', 'shredder', 'rattle', 'scrapper'];
let stuck = 0, rides = 0, total = 0;
for (let n = 0; n < N; n++) {
  const m = new Match({ robots: [keys[n % 6], keys[(n + 2) % 6]], seed: 40 + n, intro: 0.2, arena: 'ramps' });
  const bots = [new Bot(m, 0, 'hard'), new Bot(m, 1, 'hard')];
  const tip = [0, 0], up = [0, 0];
  while (m.state !== 'over' && m.t < 120) {
    for (const b of bots) b.update(1 / 240); m.step(); total += 1 / 240;
    m.robots.forEach((r, i) => {
      const p = r.body.pos, nearWall = Math.max(Math.abs(p.x), Math.abs(p.z)) > A - 0.14, ang = Math.acos(Math.min(1, Math.abs(r.up.y))) * 180 / Math.PI;
      if (nearWall && p.y > 0.04 && !up[i]) { up[i] = 1; rides++; } if (p.y < 0.035) up[i] = 0;
      if (nearWall && ang > 50) { tip[i] += 1 / 240; if (tip[i] >= 3 && tip[i] < 3 + 1 / 240) stuck++; } else tip[i] = 0;
    });
  }
  const L = m.result && m.result.winner >= 0 ? m.robots[1 - m.result.winner] : null;
  const where = L ? ` | loser at y ${L.body.pos.y.toFixed(3)}, ${Math.round(Math.acos(Math.min(1, Math.abs(L.up.y))) * 180 / Math.PI)}° tilt, ${Math.max(Math.abs(L.body.pos.x), Math.abs(L.body.pos.z)) > A - 0.14 ? 'AT A WALL' : 'in the open'}, wheels ${L.wheels.filter((w) => w.on && !w.motor.dead).length}/${L.wheels.length}` : '';
  console.log(`${m.robots[0].key} vs ${m.robots[1].key}: ${m.result ? m.result.t + 's ' + m.result.text.slice(0, 50) : 'running'}${where}`);
}
console.log(`ramp rides ${rides}, stuck on end against a wall ≥3 s: ${stuck} (in ${Math.round(total)} s of fighting)`);
