// Bot vs bot fights without a browser: who wins, how, how long. Run: node tests/sim.mjs [fights per pair]
import { Match } from '../public/js/sim/match.js';
import { Bot } from '../public/js/sim/ai.js';
import { DESIGN_KEYS } from '../public/js/sim/designs.js';
const N = +(process.argv[2] || 4);
const t0 = Date.now(); let steps = 0;
for (let i = 0; i < DESIGN_KEYS.length; i++) for (let j = i; j < DESIGN_KEYS.length; j++) {
  const a = DESIGN_KEYS[i], b = DESIGN_KEYS[j]; const res = [];
  for (let n = 0; n < N; n++) {
    const m = new Match({ robots: n % 2 ? [b, a] : [a, b], seed: 100 + n, intro: 0.5 });
    const bots = [new Bot(m, 0, 'hard'), new Bot(m, 1, 'hard')];
    let bad = '';
    while (m.state !== 'over' && m.t < 200) {
      for (const bt of bots) bt.update(1 / 240);
      m.step(); steps++;
      for (const r of m.robots) { const p = r.body.pos; if (!isFinite(p.x) || Math.abs(p.x) > 1.3 || Math.abs(p.z) > 1.3 || p.y < -0.05 || p.y > 0.85) bad = 'ESCAPED ' + r.key + ' ' + JSON.stringify(p); }
      if (bad) break;
    }
    const r = m.result || {}; const w = r.winner >= 0 ? m.robots[r.winner].key : 'draw';
    res.push(`${w.padEnd(8)} ${String(r.t).padStart(5)}s ${r.how || '-'}: ${bad || r.text} | dealt ${r.stats?.map((s) => s.dealt).join('/')} best ${r.stats?.map((s) => s.best).join('/')}`);
    if (n === 0) console.log('   log:', m.logs.slice(-6).map((l) => `[${l.t}s ${m.robots[l.r]?.key}] ${l.text}`).join(' · '));
  }
  console.log(`${a} vs ${b}\n  ` + res.join('\n  '));
}
console.log('sim speed x', ((steps / 240) / ((Date.now() - t0) / 1000)).toFixed(1), 'realtime');
