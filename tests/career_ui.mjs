// Career screens: start a season with a garage robot, fight (bots drive both sides), pit stop repairs,
// garage upgrade paid with career money, next fight starts with the damage left. node tests/career_ui.mjs /tmp/car
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const out = process.argv[2] || '/tmp/car'; (await import('node:fs')).mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errs = []; const page = await browser.newPage({ viewport: { width: 1400, height: 860 } });
page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await page.addInitScript(() => { localStorage.setItem('lbs2.autoReplay', 'false'); localStorage.setItem('lbs2.garageTut', 'true'); });
await page.goto('http://localhost:8790/?q=low'); await page.waitForTimeout(1500);
await page.click('[data-go="career"]'); await page.waitForTimeout(300);
await page.click('.cards [data-k="my0"]'); await page.click('[data-lvl] [data-k="easy"]'); await page.click('[data-go]'); await page.waitForTimeout(400);
await page.screenshot({ path: out + '/pit1.jpg', quality: 75 });
console.log('next:', (await page.textContent('.nextf')).replace(/\s+/g, ' '), '| money', await page.textContent('.money'));
const fight = async (n) => {
  await page.click('[data-go]'); await page.waitForTimeout(800);
  const r = await page.evaluate(() => { const G = window.__G; G.paused = true; G.ctrl[0] = 'bot'; G.bots[0] = new window.__Bot(G.match, 0, 'hard'); G.bots[1] = new window.__Bot(G.match, 1, 'dummy'); for (let k = 0; k < 200 && G.match.state !== 'over'; k++) window.__step(240); window.__step(16); G.paused = false; return { res: G.match.result.text, arena: G.match.arena }; });
  console.log(`fight ${n}:`, JSON.stringify(r));
  for (let i = 0; i < 40; i++) { await page.waitForTimeout(300); if (await page.$('[data-career]')) break; }
  await page.click('[data-career]'); await page.waitForTimeout(400);
};
await fight(1);
await page.screenshot({ path: out + '/pit2.jpg', quality: 75 });
const reps = await page.$$eval('.rep label', (l) => l.map((x) => x.textContent.replace(/\s+/g, ' ').trim()));
console.log('after fight 1:', await page.$eval('.money', (x) => x.textContent).catch(() => 'season over'), '| repairs:', reps.join(' / '));
if (await page.$('.rep')) {
  const m0 = await page.textContent('.money');
  if (await page.$('[data-all]')) { await page.click('[data-all]'); await page.click('[data-fix]'); await page.waitForTimeout(300); }
  console.log('repaired:', m0, '→', await page.textContent('.money'), '| left:', await page.$$eval('.rep label', (l) => l.length).catch(() => 0));
  // upgrade: a bigger weapon ESC in the garage
  await page.click('[data-gar]'); await page.waitForTimeout(300);
  await page.click('[data-opt="wesc"] tr[data-k="bl-30a"]'); await page.waitForTimeout(200);
  console.log('garage:', (await page.textContent('.g-money')).replace(/\s+/g, ' ').slice(0, 80));
  await page.click('[data-save]'); await page.waitForTimeout(300);
  console.log('after upgrade money', await page.textContent('.money'));
  await fight(2);
  console.log('after fight 2:', await page.$eval('.money', (x) => x.textContent).catch(() => 'season over: ' + 'end'));
}
await page.screenshot({ path: out + '/end.jpg', quality: 75 });
const c = await page.evaluate(() => JSON.parse(localStorage.getItem('lbs2.career')));
console.log('career saved: round', c.round, 'alive', c.alive, 'champion', c.champion, 'money', c.money, 'wear', !!c.wear, 'log', JSON.stringify(c.log));
console.log(errs.join('\n') || 'no errors'); await browser.close();
