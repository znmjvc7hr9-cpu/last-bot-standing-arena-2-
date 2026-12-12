// Browser check: opens the game, takes screenshots of the menu, a bot fight and the HUD, prints console errors.
// Needs: node dev/server.mjs 8790 running, Playwright + Chrome.   Run: node tests/browser.mjs [outdir]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW || '/opt/npm-tools/node_modules/playwright');
const out = process.argv[2] || '/tmp/shots';
const URL = process.env.URL || 'http://localhost:8790/';
import fs from 'node:fs'; fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 860 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto(URL + '?q=' + (process.env.Q || 'high'));
await page.waitForTimeout(4000);
await page.screenshot({ path: out + '/1_menu.jpg', quality: 80 });
await page.click('[data-go="bot"]');
await page.waitForTimeout(500);
await page.screenshot({ path: out + '/2_pick.jpg', quality: 80 });
await page.click('[data-go]');
// drive at the bot with the weapon on
await page.waitForTimeout(3500);
await page.keyboard.press('Space');
await page.keyboard.down('KeyW');
await page.waitForTimeout(2500);
await page.screenshot({ path: out + '/3_fight.jpg', quality: 80 });
await page.keyboard.up('KeyW');
await page.keyboard.down('KeyD'); await page.waitForTimeout(400); await page.keyboard.up('KeyD');
await page.keyboard.down('KeyW'); await page.waitForTimeout(3000); await page.keyboard.up('KeyW');
await page.screenshot({ path: out + '/4_fight.jpg', quality: 80 });
const st = await page.evaluate(() => { const v = window.__G.view; return { st: v.st, t: v.t, r: v.r.map((r) => ({ p: r.p.map((x) => +x.toFixed(2)), tm: r.tm })) }; });
console.log(JSON.stringify(st));
await page.keyboard.press('KeyC'); await page.waitForTimeout(1500);
await page.screenshot({ path: out + '/5_top.jpg', quality: 80 });
await page.keyboard.press('KeyC'); await page.waitForTimeout(1500);
await page.screenshot({ path: out + '/6_chase.jpg', quality: 80 });
const fps = await page.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(n / 2); }; requestAnimationFrame(f); }));
console.log('fps (software GL in a container, real GPUs are much faster):', fps);
console.log(errors.slice(0, 20).join('\n') || 'no console errors');
await browser.close();
