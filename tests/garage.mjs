// Garage builds from the parts catalog: stock and extreme legal builds fight the factory robots. node tests/garage.mjs [fights]
import { Match } from '../public/js/sim/match.js';
import { Bot } from '../public/js/sim/ai.js';
import * as GR from '../public/js/sim/garage.js';
const N = +(process.argv[2] || 2);
const mod = (layout, o) => GR.autoPlace({ ...GR.stock(layout), ...o });
const builds = {
  g_bar: GR.stock('bar'), g_drum: GR.stock('drum'), g_wedge: GR.stock('wedge'),
  g_glass: mod('bar', { battery: '3s-450', drive: 'hpcb12-50', wesc: 'bl-30a', wmotor: '2204-2300', frame: 'pla', armor: { plates: ['pla', 2], front: ['pla', 3], back: ['pla', 2], sides: ['tpu', 3] } }),
  g_pusher: mod('wedge', { drive: 'hpcb-100', flip: 'soft', desc: 'dual-10a', armor: { plates: ['al', 1.5], front: ['hardox', 2.5], back: ['al', 2], sides: ['ti', 1.5] } }),
  g_cheap: mod('drum', { drive: 'n20-300', battery: '2s-450', frame: 'pla', wmotor: '1806-2300', wesc: 'bl-12a' }),
  g_risky: mod('bar', { wires: { sig: [0.07, -0.03], bat: [-0.045, -0.04], mL: [-0.004, -0.043] } }),
};
for (const [k, b] of Object.entries(builds)) { const a = GR.analyze(b); console.log(k.padEnd(9), a.g + ' g', '$' + a.usd, a.ok ? 'LEGAL  ' : 'ILLEGAL', `spd ${a.speed.toFixed(1)} push ${a.push.toFixed(1)} E ${Math.round(a.wpnE)} spin ${a.spin.toFixed(1)} armor ${a.armorJ}`, '|', a.warnings.map((w) => w.t).join(' | ')); GR.register(k, b); }
const wins = {}; let nan = 0;
for (const k of Object.keys(builds)) for (const f of ['fang', 'thumper', 'doorstop']) for (let n = 0; n < N; n++) {
  const m = new Match({ robots: n % 2 ? [f, k] : [k, f], seed: 900 + n * 13 + k.length, intro: 0.2 });
  const bots = [new Bot(m, 0, 'hard'), new Bot(m, 1, 'hard')];
  while (m.state !== 'over' && m.t < 200) { for (const bt of bots) bt.update(1 / 240); m.step(); }
  const r = m.result, bad = m.robots.some((x) => !isFinite(x.body.pos.x)); if (bad) nan++;
  const w = r.winner >= 0 ? m.robots[r.winner].key : 'draw';
  wins[k] = (wins[k] || 0) + (w === k ? 1 : 0);
  const cuts = m.logs.filter((l) => / CUT/.test(l.text)).map((l) => l.text.split(':')[0]);
  console.log(`${k} vs ${f}: ${w} ${r.t.toFixed(1)}s ${r.how}${bad ? ' NaN!' : ''} — ${r.text.slice(0, 50)}${cuts.length ? ' | cuts: ' + cuts.join(', ') : ''}`);
}
console.log('garage wins', JSON.stringify(wins), 'of', 3 * N, 'each', nan ? 'NaN ' + nan : '');
