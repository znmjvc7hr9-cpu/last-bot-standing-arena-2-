// Online check on the local dev server: host creates a room, guest joins by code, the fight starts,
// the guest drives, both sides must see the same robots moving. Run with node dev/server.mjs 8790.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW || '/opt/npm-tools/node_modules/playwright');
const out = process.argv[2] || '/tmp/online';
import fs from 'node:fs'; fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const mk = async () => { const ctx = await browser.newContext({ viewport: { width: 1100, height: 680 } }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text())); await p.goto('http://localhost:8790/?q=low'); await p.waitForTimeout(2500); return { p, errs }; };
const H = await mk(), Gs = await mk();
await H.p.click('[data-go="online"]'); await H.p.fill('[data-name]', 'HOSTY'); await H.p.click('[data-create]');
await H.p.waitForTimeout(1200);
const code = (await H.p.textContent('.code')).trim();
console.log('room code', code, '|', await H.p.textContent('[data-st]'));
await Gs.p.click('[data-go="online"]'); await Gs.p.fill('[data-name]', 'GUESTY');
await Gs.p.click('.cards [data-k="doorstop"]');
await Gs.p.fill('[data-code]', code); await Gs.p.click('[data-join]');
for (let i = 0; i < 20; i++) { await H.p.waitForTimeout(500); if (!(await H.p.isDisabled('[data-go]'))) break; }
console.log('host status:', await H.p.textContent('[data-st]'), '| guest status:', await Gs.p.textContent('[data-st]'));
console.log('host sees guest as:', await H.p.textContent('[data-p1]'), await H.p.textContent('[data-r1]'));
await H.p.screenshot({ path: out + '/lobby_host.jpg', quality: 70 });
await H.p.click('[data-go]');
await H.p.waitForTimeout(1500);
// guest drives forward with the weapon key
await Gs.p.keyboard.down('ArrowUp');
await Gs.p.keyboard.press('Enter');          // weapon on
await H.p.waitForTimeout(2500);               // a few input packets reach the host
for (let i = 0; i < 4; i++) { await H.p.evaluate(() => window.__step(240)); await H.p.waitForTimeout(1500); }
const hv = await H.p.evaluate(() => window.__G.view && window.__G.view.r.map((r) => r.p.map((x) => +x.toFixed(2))));
const gv = await Gs.p.evaluate(() => window.__G.view && { mode: window.__G.mode, t: window.__G.view.t, r: window.__G.view.r.map((r) => r.p.map((x) => +x.toFixed(2))) });
const link = await H.p.evaluate(() => [window.__G.mode, window.__G.net && window.__G.net.mode, document.querySelector('#ui').innerText.slice(0, 120)]);
console.log('link:', link, '\nhost view:', JSON.stringify(hv), '\nguest view:', JSON.stringify(gv));
await Gs.p.screenshot({ path: out + '/guest.jpg', quality: 70 });
await H.p.screenshot({ path: out + '/host.jpg', quality: 70 });
console.log('errors host:', H.errs.join(' | ') || 'none', '\nerrors guest:', Gs.errs.join(' | ') || 'none');
await browser.close();
