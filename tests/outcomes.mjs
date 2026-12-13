// Outcome summary for balance: how fights end and how long they take. node tests/outcomes.mjs [fights per pair]
import { Match } from '../public/js/sim/match.js';
import { Bot } from '../public/js/sim/ai.js';
import { DESIGN_KEYS } from '../public/js/sim/designs.js';
const N = +(process.argv[2] || 4), lvl = process.argv[3] || 'hard', arena = process.argv[4] || 'box';
const how = {}, why = {}, wins = {}, times = []; let fights = 0;
for (let i = 0; i < DESIGN_KEYS.length; i++) for (let j = i; j < DESIGN_KEYS.length; j++) for (let n = 0; n < N; n++) {
  const a = DESIGN_KEYS[i], b = DESIGN_KEYS[j];
  const m = new Match({ robots: n % 2 ? [b, a] : [a, b], seed: 500 + n * 7 + i * 31 + j, intro: 0.2, arena });
  const bots = [new Bot(m, 0, lvl), new Bot(m, 1, lvl)];
  while (m.state !== 'over' && m.t < 200) { for (const bt of bots) bt.update(1 / 240); m.step(); }
  const r = m.result; fights++;
  how[r.how] = (how[r.how] || 0) + 1; times.push(r.t);
  if (r.how === 'ko') { const t = r.text.split('— ')[1] || r.text; why[t] = (why[t] || 0) + 1; }
  const w = r.winner >= 0 ? m.robots[r.winner].key : 'draw'; wins[w] = (wins[w] || 0) + 1;
}
times.sort((x, y) => x - y);
console.log('fights', fights, '| end by', JSON.stringify(how), '| median time', times[Math.floor(times.length / 2)], 's');
console.log('KO reasons', JSON.stringify(why));
console.log('wins', JSON.stringify(wins));
