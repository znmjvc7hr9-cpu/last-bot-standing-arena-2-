// Knockout replay picks the right hit: bot fights without a browser; for every KO the clip's hit must be
// the last hit on the loser before it lost its drive (never a hit on the wreck afterwards). node tests/kohit.mjs [n]
import { Match } from '../public/js/sim/match.js';
import { Bot } from '../public/js/sim/ai.js';
import { Recorder } from '../public/js/game/replay.js';
const N = +(process.argv[2] || 12), pairs = [['fang', 'thumper'], ['shredder', 'rattle'], ['thumper', 'fang'], ['rattle', 'scrapper'], ['fang', 'shredder'], ['doorstop', 'thumper']];
let ko = 0, bad = 0;
for (let k = 0; k < N; k++) {
  const [a, b] = pairs[k % pairs.length];
  const m = new Match({ robots: [a, b], seed: 70 + k * 11, intro: 0.2 }), bots = [new Bot(m, 0, 'hard'), new Bot(m, 1, 'hard')], rec = new Recorder();
  const hits = [];
  while (m.state !== 'over' && m.t < 200) {
    bots[0].update(1 / 240); bots[1].update(1 / 240); m.step();
    if (Math.round(m.t * 240) % 8 === 0 || m.state === 'over') { const fx = m.takeFx(); for (const e of fx) if (e.k === 'hit' && e.E >= 2) hits.push({ t: m.t, tgt: e.t, E: e.E }); rec.addFx(fx, m.t); rec.frame(m.view()); }
  }
  const res = m.result; rec.close(m.view(), res);
  if (res.how !== 'ko' || res.winner < 0) continue;
  ko++;
  const L = 1 - res.winner, ht = rec.ko ? rec.ko.hitT ?? rec.ko.t : null;
  const after = hits.filter((h) => h.tgt === L && h.t > res.since + 0.35 && ht != null && Math.abs(h.t - ht) < 0.01);
  const wrong = ht != null && ht > res.since + 0.35;
  if (wrong) bad++;
  console.log(`${a} v ${b}: ${res.text} · lost drive at ${res.since} s · replay hit at ${ht != null ? ht.toFixed(2) : '-'} s · ${rec.ko ? rec.ko.why : ''}${wrong ? '  <-- AFTER IT WAS ALREADY DEAD' : ''}`);
}
console.log(`${ko} knockouts, ${bad} replays of a hit after the robot was already dead`);
