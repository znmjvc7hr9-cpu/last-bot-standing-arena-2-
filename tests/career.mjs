// Career: a season with bot drivers on both sides; damage must carry over between fights and repairs must fix it.
// node tests/career.mjs
import { Match } from '../public/js/sim/match.js';
import { Bot } from '../public/js/sim/ai.js';
import * as C from '../public/js/sim/career.js';
import { wearOf, applyWear, repairList } from '../public/js/sim/wear.js';
import { DESIGNS } from '../public/js/sim/designs.js';
const c = C.newCareer(process.argv[2] || 'fang', 'normal', +(process.argv[3] || 1234));
C.registerField(c);
console.log('field:', c.field.map((f) => `${f.name} (${DESIGNS[f.key].name})`).join(', '));
let problems = 0;
while (c.alive) {
  const opp = C.opponent(c), ar = C.arenaFor(c);
  const m = new Match({ robots: [c.robot, opp.key], names: ['YOU', opp.name], seed: 99 + c.round, intro: 0.2, arena: ar });
  applyWear(m.robots[0], c.wear);
  if (c.wear) {   // the wear must survive the round trip exactly
    const back = wearOf(m.robots[0]);
    for (const k of ['armor', 'wheels', 'cut', 'bits']) if (JSON.stringify(back[k]) !== JSON.stringify(c.wear[k])) { problems++; console.log('  WEAR MISMATCH', k, JSON.stringify(back[k]), JSON.stringify(c.wear[k])); }
  }
  const bots = [new Bot(m, 0, 'hard'), new Bot(m, 1, C.botLevel(c))];
  while (m.state !== 'over' && m.t < 200) { for (const b of bots) b.update(1 / 240); m.step(); }
  const won = m.result.winner === 0, ko = m.result.how === 'ko';
  const w = wearOf(m.robots[0]), list = repairList(DESIGNS[c.robot], w);
  const before = m.robots[0];
  const prize = C.finishRound(c, won, ko);
  console.log(`${C.ROUND_NAMES[Math.min(2, c.log.length - 1)]} vs ${opp.name} (${DESIGNS[opp.key].name}, ${ar}): ${won ? 'WON' : 'LOST'} ${m.result.t}s ${m.result.how} +$${prize} → $${c.money}`);
  console.log('   repairs:', list.map((r) => `${r.name} $${r.cost}${r.must ? ' MUST' : ''}`).join(' | ') || 'none');
  // pay for the cheap half and the must-fix ones; the rest stays broken
  const fixed = JSON.parse(JSON.stringify(w));
  for (const r of list) if (r.must || r.cost <= 10) { if (c.money >= r.cost) { c.money -= r.cost; r.fix(fixed); } }
  const after = repairList(DESIGNS[c.robot], fixed);
  if (after.some((r) => r.must)) { console.log('   still must-fix after paying:', after.filter((r) => r.must).map((r) => r.name)); }
  c.wear = fixed;
}
console.log(c.champion ? 'CHAMPION' : 'OUT', 'money', c.money, problems ? 'PROBLEMS ' + problems : 'wear round-trip ok');
