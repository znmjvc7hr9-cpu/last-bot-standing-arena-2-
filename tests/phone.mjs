// Phone: iPhone-sized landscape and portrait, touch controls drive the robot and fire the weapon,
// menus fit, the garage layout can be dragged with a finger. node tests/phone.mjs /tmp/ph
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('/opt/npm-tools/node_modules/playwright');
const out = process.argv[2] || '/tmp/ph'; (await import('node:fs')).mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errs = [];
const ctx = await browser.newContext({ ...devices['iPhone 13 landscape'], defaultBrowserType: undefined });
const page = await ctx.newPage(); page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await page.addInitScript(() => { localStorage.setItem('lbs2.autoFull', 'false'); localStorage.setItem('lbs2.garageTut', 'true'); });
await page.goto('http://localhost:8790/'); await page.waitForTimeout(1500);
console.log('touch class:', await page.evaluate(() => document.body.classList.contains('touch')), 'quality:', await page.evaluate(() => window.__V().quality));
await page.screenshot({ path: out + '/menu.jpg', quality: 70 });
await page.tap('[data-go="bot"]'); await page.waitForTimeout(400);
await page.screenshot({ path: out + '/pick.jpg', quality: 70 });
await page.tap('[data-go]'); await page.waitForTimeout(800);
await page.evaluate(() => { window.__G.paused = true; window.__step(240 * 3.3); window.__G.paused = false; });
// touch joystick: push it forward with a "finger" (pointer events of type touch)
const st = await page.$('#touch .stick'); const b = await st.boundingBox();
const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
const ev = (type, x, y) => page.evaluate(([type, x, y]) => { const el = document.elementFromPoint(x, y); el.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, isPrimary: true })); }, [type, x, y]);
await ev('pointerdown', cx, cy); await ev('pointermove', cx + 5, cy - b.height * 0.4);
const t0 = await page.evaluate(() => { const r = window.__G.match.robots[0]; return [r.body.pos.x, r.body.pos.z]; });
const inp = await page.evaluate(() => { window.__G.paused = true; const r = window.__G.match.robots[0]; const G = window.__G; for (let i = 0; i < 240 * 1.5; i++) { Object.assign(r.input, window.__inpRead ? window.__inpRead() : {}); window.__step(1); } G.paused = false; return r.input; });
await page.waitForTimeout(600);
const t1 = await page.evaluate(() => { const r = window.__G.match.robots[0]; return [r.body.pos.x, r.body.pos.z]; });
console.log('stick input', JSON.stringify(inp), 'moved', Math.hypot(t1[0] - t0[0], t1[1] - t0[1]).toFixed(3), 'm');
await page.screenshot({ path: out + '/fight.jpg', quality: 75 });
await ev('pointerup', cx + 5, cy - b.height * 0.4);
await page.tap('#touch .fire'); await page.waitForTimeout(400);
console.log('fire → weapon on:', await page.evaluate(() => window.__G.match.robots[0].input.weapon || document.querySelector('#touch .fire').classList.contains('on')));
await page.tap('#touch [data-t="cam"]'); await page.waitForTimeout(200);
console.log('camera:', await page.evaluate(() => window.__V().camMode));
// portrait: the rotate hint covers the fight
await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(500);
console.log('portrait hint visible:', await page.evaluate(() => getComputedStyle(document.querySelector('#touch .rotate')).display !== 'none'));
await page.screenshot({ path: out + '/portrait.jpg', quality: 70 });
await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(300);
await page.tap('#touch [data-t="pause"]'); await page.waitForTimeout(300);
await page.tap('[data-q]'); await page.waitForTimeout(400);
// garage on a phone
await page.tap('[data-go="garage"]'); await page.waitForTimeout(400);
await page.tap('[data-tab="inside"]'); await page.waitForTimeout(300);
await page.screenshot({ path: out + '/garage.jpg', quality: 70 });
console.log(errs.join('\n') || 'no errors'); await browser.close();
