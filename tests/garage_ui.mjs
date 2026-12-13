// Garage screen: tutorial, catalog picks, inside layout (drag a part, route a wire), checklist, test fight.
// node tests/garage_ui.mjs /tmp/gar
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const out = process.argv[2] || '/tmp/gar'; (await import('node:fs')).mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errs = []; const page = await browser.newPage({ viewport: { width: 1440, height: 860 } });
page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await page.goto('http://localhost:8790/?q=low'); await page.waitForTimeout(1500);
await page.click('[data-go="garage"]'); await page.waitForTimeout(400);
console.log('tutorial shown:', !!(await page.$('.g-tut')));
await page.screenshot({ path: out + '/tut.jpg', quality: 75 });
await page.click('.g-tut [data-skip]');
await page.screenshot({ path: out + '/parts.jpg', quality: 75 });
// pick parts from the catalog
await page.click('[data-opt="drive"] tr[data-k="hp-50"]');
await page.click('[data-opt="battery"] tr[data-k="3s-450"]');
await page.click('[data-opt="wmotor"] tr[data-k="2207-1750"]');
await page.click('[data-help="battery"]');
console.log('help text:', (await page.textContent('.g-help')).slice(0, 50));
console.log('warnings:', await page.$$eval('.g-warn div', (d) => d.map((x) => x.textContent)));
// inside: drag the battery to the left edge, route the drive signal wire into the side
await page.click('[data-tab="inside"]'); await page.waitForTimeout(200);
const svg = await page.$('[data-svg]'); const bb = await svg.boundingBox();
const toPx = async (x, z) => page.evaluate(([x, z]) => { const s = document.querySelector('[data-svg]'), p = s.createSVGPoint(); p.x = z * 1000; p.y = -x * 1000; const q = p.matrixTransform(s.getScreenCTM()); return [q.x, q.y]; }, [x, z]);
const before = await page.evaluate(() => JSON.parse(localStorage.getItem('lbs2.garage') || 'null'));
const bat = await page.$('.c-battery rect'); const bbb = await bat.boundingBox();
await page.mouse.move(bbb.x + bbb.width / 2, bbb.y + bbb.height / 2); await page.mouse.down();
const [tx, ty] = await toPx(-0.03, 0.03); await page.mouse.move(tx, ty, { steps: 6 }); await page.mouse.up();
const h = await page.$('[data-drag="wire:sig"]'); const hb = await h.boundingBox();
await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2); await page.mouse.down();
const [wx, wy] = await toPx(0.072, -0.03); await page.mouse.move(wx, wy, { steps: 6 }); await page.mouse.up();
await page.waitForTimeout(200);
await page.screenshot({ path: out + '/inside.jpg', quality: 80 });
console.log('inside warnings:', await page.$$eval('.g-warn div', (d) => d.map((x) => x.textContent)));
await page.click('[data-tab="guide"]'); await page.waitForTimeout(200);
await page.screenshot({ path: out + '/guide.jpg', quality: 75 });
console.log('checklist:', await page.$$eval('.g-check li', (d) => d.map((x) => x.textContent)));
// back to a legal build and fight with it
await page.click('[data-reset]'); await page.waitForTimeout(200);
await page.click('[data-tab="inside"]'); await page.waitForTimeout(200);
const h2 = await page.$('[data-drag="wire:sig"]'); const hb2 = await h2.boundingBox();
await page.mouse.move(hb2.x + hb2.width / 2, hb2.y + hb2.height / 2); await page.mouse.down(); const [w2x, w2y] = await toPx(-0.01, 0.0); await page.mouse.move(w2x, w2y, { steps: 4 }); await page.mouse.up();
console.log('save enabled:', !(await page.$eval('[data-save]', (x) => x.disabled)), await page.$$eval('.g-warn div', (d) => d.map((x) => x.textContent)));
await page.click('[data-test]'); await page.waitForTimeout(1200);
const r = await page.evaluate(() => { const G = window.__G; G.paused = true; window.__step(240 * 6); const r0 = G.match.robots[0]; return { name: r0.d.name, mass: r0.d.mass, wires: r0.deform.wires.map((w) => w.id + ':' + w.pts.length).join(' '), interior: Object.keys(r0.d.interior || {}).join(','), V: r0.bat.V.toFixed(2) }; });
console.log('fight robot:', JSON.stringify(r));
await page.evaluate(() => { const V = window.__V(); V.camMode = 'free'; V.snapCam = true; const G = window.__G, rb = G.match.robots[0]; rb.armor.top.on = false; const p = rb.body.pos; V.free = { pos: [p.x + 0.02, 0.32, p.z + 0.12], tgt: [p.x, 0.01, p.z] }; });
await page.waitForTimeout(2500); await page.screenshot({ path: out + '/wires3d.jpg', quality: 80 });
// a part turned 90° must not make a legal robot illegal in the robot picker (bug 13.12)
await page.evaluate(() => { localStorage.setItem('lbs2.garageTab', '"inside"'); });
await page.goto('http://localhost:8790/?q=low'); await page.waitForTimeout(1200);
await page.click('[data-go="garage"]'); await page.waitForTimeout(400);
await page.dblclick('.c-esc rect'); await page.waitForTimeout(200);
const rot = await page.$eval('.g-warn', (x) => x.textContent);
if (!/OVERLAP|STICKS OUT/.test(rot)) { await page.click('[data-save]'); await page.waitForTimeout(200); }
else { await page.dblclick('.c-esc rect'); await page.click('[data-save]'); }
await page.click('[data-back]'); await page.waitForTimeout(300);
await page.click('[data-go="bot"]'); await page.waitForTimeout(300);
const card = await page.$eval('.cards [data-k="my0"]', (c) => ({ disabled: c.disabled, text: c.textContent.replace(/\s+/g, ' ').slice(0, 60) }));
console.log('slot 1 card after turning a part:', JSON.stringify(card), card.disabled ? 'BUG' : 'ok');
console.log(errs.join('\n') || 'no errors'); await browser.close();
