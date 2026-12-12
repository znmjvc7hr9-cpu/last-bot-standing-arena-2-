// Screenshots of a real bot-vs-bot fight with the player HUD (the sim is stepped by hand: software GL is slow).
// Needs node dev/server.mjs 8790.   Run: node tests/shots.mjs [outdir] [robotA] [robotB]
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW || '/opt/npm-tools/node_modules/playwright');
const out = process.argv[2] || '/tmp/shots2'; fs.mkdirSync(out, { recursive: true });
const A = process.argv[3] || 'fang', B = process.argv[4] || 'thumper';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 860 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto('http://localhost:8790/?q=' + (process.env.Q || 'high'));
await page.waitForTimeout(6000);
await page.screenshot({ path: out + '/0_menu.jpg', quality: 80 });
await page.evaluate(([a, b]) => { localStorage.setItem('lbs2.robot', JSON.stringify(a)); localStorage.setItem('lbs2.foe', JSON.stringify(b)); }, [A, B]);
await page.click('[data-go="bot"]'); await page.waitForTimeout(300); await page.click('[data-go]');
await page.evaluate(() => { window.__V().snapCam = true; const G = window.__G; G.paused = true; G.ctrl[0] = 'bot'; G.bots[0] = new window.__Bot(G.match, 0, 'hard'); });
let shot = 1;
for (const secs of [3.4, 6, 9, 14, 22, 35, 50]) {
  await page.evaluate((s) => { const G = window.__G; const n = Math.round((s - G.match.t) * 240); window.__step(n); }, secs);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${out}/${shot++}_t${secs}.jpg`, quality: 80 });
}
const v = await page.evaluate(() => ({ logs: window.__G.match.logs.map((l) => l.t + ' ' + l.r + ' ' + l.text), st: window.__G.match.state }));
console.log(v.st, v.logs.slice(-12).join('\n'));
console.log(errors.join('\n') || 'no errors');
await browser.close();
