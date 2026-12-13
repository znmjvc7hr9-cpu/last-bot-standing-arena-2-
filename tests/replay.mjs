// Replays: a bot fight runs to the end, then the biggest-hit replay must play from 3 cameras, the result screen
// must offer the replays, and "save clip" must produce a video file. node tests/replay.mjs /tmp/rp
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const out = process.argv[2] || '/tmp/rp'; (await import('node:fs')).mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errs = []; const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, acceptDownloads: true });
page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await page.addInitScript(() => { localStorage.setItem('lbs2.robot', '"fang"'); localStorage.setItem('lbs2.foe', '"rattle"'); localStorage.setItem('lbs2.level2', '"hard"'); });
await page.goto('http://localhost:8790/?q=low'); await page.waitForTimeout(1500);
await page.click('[data-go="bot"]'); await page.waitForTimeout(300); await page.click('[data-go]');
// both robots driven by hard bots, run until the fight ends
const res = await page.evaluate(() => { const G = window.__G; G.paused = true; G.ctrl[0] = 'bot'; G.bots[0] = new window.__Bot(G.match, 0, 'hard');
  for (let k = 0; k < 200 && G.match.state !== 'over'; k++) window.__step(240); return { st: G.match.state, t: G.match.t.toFixed(1), best: G.rec.best && Math.round(G.rec.best.E), frames: G.rec.buf.length }; });
console.log('fight', JSON.stringify(res));
await page.evaluate(() => { window.__step(16); window.__G.paused = false; });
// the result comes after ~1.8 s; replay starts
let rp = null; for (let i = 0; i < 40 && !rp; i++) { await page.waitForTimeout(300); rp = await page.evaluate(() => (window.__G.replay ? { shot: window.__G.replay.shot, title: window.__G.replay.clip.title, n: window.__G.replay.clip.frames.length } : null)); }
console.log('replay started:', JSON.stringify(rp));
// a knockout must replay the hit that broke the robot, not the quiet seconds of the count-out at the end
const ko = await page.evaluate(() => { const G = window.__G, R = G.rec, m = G.match; return { how: m.result.how, text: m.result.text, end: m.t.toFixed(1), ko: R.ko ? { title: R.ko.title, hitT: R.ko.hitT.toFixed(1), E: Math.round(R.ko.E), why: R.ko.why } : null, playing: G.replay && G.replay.clip.title }; });
console.log('knockout clip:', JSON.stringify(ko), ko.how === 'ko' ? (ko.ko && ko.playing === 'THE KNOCKOUT' ? 'ok' : 'MISSING') : '(no KO in this fight)');
await page.evaluate(() => (window.__rpSpeed = 0.0001));
const shots = [];
for (const [shot, at] of [[0, -0.3], [0, 0.15], [1, 0.05], [2, 0.4]]) {
  await page.evaluate(([shot, at]) => { const P = window.__G.replay; while (P.shot < shot) P.next(); P.t = P.c.hitT + at; P.lastT = P.t - 0.05; window.__V().snapCam = true; }, [shot, at]);
  await page.waitForTimeout(1600); const f = `${out}/shot${shot}_${at}.jpg`; await page.screenshot({ path: f, quality: 80 }); shots.push(f);
}
console.log('shots', shots.join(' '));
await page.evaluate(() => (window.__rpSpeed = 40));
for (let i = 0; i < 60; i++) { await page.waitForTimeout(300); if (await page.$('[data-rp]')) break; }
console.log('result buttons:', await page.$$eval('[data-rp]', (b) => b.map((x) => x.textContent)));
await page.screenshot({ path: out + '/result.jpg', quality: 80 });
// save video (fast replay)
await page.evaluate(() => (window.__rpSpeed = 6));
const dl = page.waitForEvent('download', { timeout: 120000 }).catch(() => null);
await page.click('[data-rp="save"]');
const d = await dl; if (d) { const p = out + '/' + d.suggestedFilename(); await d.saveAs(p); console.log('video saved', p, (await import('node:fs')).statSync(p).size, 'bytes'); } else console.log('NO VIDEO');
console.log(errs.join('\n') || 'no errors'); await browser.close();
