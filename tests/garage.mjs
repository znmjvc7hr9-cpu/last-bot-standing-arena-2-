// Garage builds: every stock layout + a few extreme legal builds fight the factory robots. node tests/garage.mjs [fights]
import { Match } from '../public/js/sim/match.js';
import { Bot } from '../public/js/sim/ai.js';
import * as GR from '../public/js/sim/garage.js';
const N = +(process.argv[2] || 2);
const builds = {
  g_bar: GR.STOCK.bar, g_drum: GR.STOCK.drum, g_wedge: GR.STOCK.wedge,
  g_glass: { ...GR.clone(GR.STOCK.bar), battery: '3s450', wesc: 35, wmotor: 's', frame: 'pla', armor: { plates: ['pla', 2], front: ['pla', 3], back: ['pla', 2], sides: ['tpu', 3] } },
  g_tank: { ...GR.clone(GR.STOCK.wedge), drive: 'hpcb', gear: 'torque', flip: 'soft', armor: { plates: ['al', 1.5], front: ['hardox', 2.5], back: ['al', 2], sides: ['ti', 1.5] } },
  g_cheap: { ...GR.clone(GR.STOCK.drum), drive: 'econ', battery: '2s450', frame: 'pla' },
};
for (const [k, b] of Object.entries(builds)) { const a = GR.analyze(b); console.log(k, a.g + ' g', '$' + a.usd, a.ok ? 'LEGAL' : 'ILLEGAL', a.warnings.map((w) => w.t).join(' | ')); GR.register(k, b); }
const wins = {};
for (const k of Object.keys(builds)) for (const f of ['fang', 'thumper', 'doorstop']) for (let n = 0; n < N; n++) {
  const m = new Match({ robots: n % 2 ? [f, k] : [k, f], seed: 900 + n * 13 + k.length, intro: 0.2 });
  const bots = [new Bot(m, 0, 'hard'), new Bot(m, 1, 'hard')];
  while (m.state !== 'over' && m.t < 200) { for (const bt of bots) bt.update(1 / 240); m.step(); }
  const r = m.result, bad = m.robots.some((x) => !isFinite(x.body.pos.x));
  const w = r.winner >= 0 ? m.robots[r.winner].key : 'draw';
  wins[k] = (wins[k] || 0) + (w === k ? 1 : 0);
  console.log(`${k} vs ${f}: ${w} ${r.t.toFixed(1)}s ${r.how}${bad ? ' NaN!' : ''} — ${r.text.slice(0, 60)}`);
}
console.log('garage wins', JSON.stringify(wins), 'of', 3 * N, 'each');
