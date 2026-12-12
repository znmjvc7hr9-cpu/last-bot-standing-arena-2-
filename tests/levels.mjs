// Bot level check: a 'hard' bot stands in for a good player and fights each level. node tests/levels.mjs [n]
import { Match } from '../public/js/sim/match.js';
import { Bot, BOT_LEVELS } from '../public/js/sim/ai.js';
import { DESIGN_KEYS } from '../public/js/sim/designs.js';
const N = +(process.argv[2] || 2), player = process.argv[3] || 'normal';
for (const lvl of BOT_LEVELS) {
  let win = 0, lose = 0, draw = 0, t = 0, n = 0;
  for (const a of DESIGN_KEYS) for (const b of DESIGN_KEYS) for (let k = 0; k < N; k++) {
    const m = new Match({ robots: [a, b], seed: 900 + k * 13 + n, intro: 0.2 });
    const bots = [new Bot(m, 0, player), new Bot(m, 1, lvl)];
    while (m.state !== 'over' && m.t < 200) { bots[0].update(1 / 240); bots[1].update(1 / 240); m.step(); }
    const w = m.result.winner; if (w === 0) win++; else if (w === 1) lose++; else draw++; t += m.result.t; n++;
  }
  console.log(`player(${player}) vs ${lvl.padEnd(6)}: wins ${win}, losses ${lose}, draws ${draw} of ${n} · avg fight ${Math.round(t / n)} s`);
}
