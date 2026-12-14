// Closed-testing gate: run GATE=1 node dev/server.mjs 8791, then node tests/gate.mjs /tmp/gate
// Wrong password stays out, the tester password gets in, the game loads, and an online room still opens.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW || '/opt/npm-tools/node_modules/playwright');
import fs from 'node:fs';
const out = process.argv[2] || '/tmp/gate'; fs.mkdirSync(out, { recursive: true });
const URL0 = 'http://localhost:8791';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1000, height: 640 } });
const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(URL0 + '/?q=low'); await p.waitForTimeout(600);
await p.screenshot({ path: out + '/gate.jpg', quality: 75 });
console.log('gate shown:', await p.isVisible('input[name=pw]'));
await p.fill('input[name=pw]', 'nope'); await p.click('button'); await p.waitForTimeout(900);
console.log('wrong password:', (await p.textContent('.err')).trim(), '| still at gate:', await p.isVisible('input[name=pw]'));
await p.fill('input[name=pw]', 'notadminimtester'); await p.click('button'); await p.waitForTimeout(3000);
console.log('after tester password, url:', p.url().replace(URL0, ''), '| game menu:', await p.isVisible('[data-go="online"]'));
await p.click('[data-go="online"]'); await p.fill('[data-name]', 'T'); await p.click('[data-create]'); await p.waitForTimeout(1500);
console.log('online room:', (await p.textContent('[data-st]')).trim());
await p.screenshot({ path: out + '/in.jpg', quality: 60 });
const fresh = await (await browser.newContext()).newPage();
const r = await fresh.goto(URL0 + '/js/main.js');
console.log('game file without password:', r.status());
console.log('errors:', errs.join(' | ') || 'none');
await browser.close();
