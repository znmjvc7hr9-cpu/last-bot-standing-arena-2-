// Online on every arena: the guest must get a picture (no errors in its render loop). node tests/online_arenas.mjs /tmp/oa [arena…]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW || '/opt/npm-tools/node_modules/playwright');
import fs from 'node:fs';
const out = process.argv[2] || '/tmp/oa'; fs.mkdirSync(out, { recursive: true });
const arenas = process.argv.slice(3).length ? process.argv.slice(3) : ['box', 'ramps', 'saws', 'hammer', 'pit', 'chaos'];
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const mk = async (q) => { const ctx = await browser.newContext({ viewport: { width: 1000, height: 620 } }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text())); await p.goto('http://localhost:8790/?q=low' + q); await p.waitForTimeout(2000); return { p, errs, ctx }; };
let bad = 0;
for (const ar of arenas) {
  const H = await mk(''), Gs = await mk(process.env.GQ || '');
  await H.p.click('[data-go="online"]'); await H.p.fill('[data-name]', 'HOST'); await H.p.click('[data-create]');
  await H.p.waitForTimeout(1000);
  await H.p.click(`[data-arena] [data-k="${ar}"]`);
  const code = (await H.p.textContent('.code')).trim();
  await Gs.p.click('[data-go="online"]'); await Gs.p.fill('[data-name]', 'GUEST'); await Gs.p.click('.cards [data-k="shredder"]');
  await Gs.p.fill('[data-code]', code); await Gs.p.click('[data-join]');
  for (let i = 0; i < 20; i++) { await H.p.waitForTimeout(500); if (!(await H.p.isDisabled('[data-go]'))) break; }
  // DROP=1: the fast (unreliable) channel loses every snapshot, as on a bad link; the guest must still get a picture
  if (process.env.DROP) await H.p.evaluate(() => { const n = window.__G.net; if (n.dcU) n.dcU.send = () => {}; });
  else await H.p.evaluate(() => { const n = window.__G.net; window.__bytes = 0; window.__snaps = 0; if (n.dcU) { const o = n.dcU.send.bind(n.dcU); n.dcU.send = (s) => { if (s.startsWith('{"k":"snap"')) { window.__bytes += s.length; window.__snaps++; } o(s); }; } });
  await H.p.click('[data-go]');
  await Gs.p.keyboard.down('ArrowUp'); await Gs.p.keyboard.press('Enter');
  await H.p.waitForTimeout(9000);
  const g = await Gs.p.evaluate(() => ({ mode: window.__G.mode, view: !!window.__G.view, t: window.__G.view && +window.__G.view.t.toFixed(1), ar: window.__G.view && window.__G.view.ar, touchUi: document.body.classList.contains('touch'), askedReliable: window.__G.guestAsk, camOk: Number.isFinite(window.__V().camP.x + window.__V().camT.x) }));
  await Gs.p.screenshot({ path: `${out}/guest_${ar}.jpg`, quality: 60 });
  g.snapAvg = await H.p.evaluate(() => window.__snaps ? Math.round(window.__bytes / window.__snaps) : null);
  g.net = await Gs.p.evaluate(() => (document.querySelector('.netinfo') || {}).textContent || '');
  g.big = await Gs.p.evaluate(() => document.querySelector('#hud').querySelector('.bigmsg') ? document.querySelector('#hud .bigmsg').innerText : '');
  const ok = g.view && g.camOk && !Gs.errs.length;
  if (!ok) bad++;
  console.log(ar.padEnd(7), ok ? 'OK ' : 'BAD', JSON.stringify(g), '| guest errors:', Gs.errs.slice(0, 3).join(' | ') || 'none', '| host errors:', H.errs.slice(0, 2).join(' | ') || 'none');
  await H.ctx.close(); await Gs.ctx.close();
}
console.log(bad ? `${bad} arena(s) broken for the guest` : 'all arenas OK for the guest');
await browser.close();
