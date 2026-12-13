// Arenas: screenshot every arena with its hazards active (saws up, hammer down, pit open). node tests/arenas.mjs /tmp/ar
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const out = process.argv[2] || '/tmp/ar'; (await import('node:fs')).mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errs = []; const page = await browser.newPage({ viewport: { width: 1200, height: 700 } });
page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
for (const ar of ['saws', 'hammer', 'pit', 'chaos']) {
  await page.addInitScript((ar) => { localStorage.setItem('lbs2.arena', JSON.stringify(ar)); localStorage.setItem('lbs2.autoReplay', 'false'); }, ar);
  await page.goto('http://localhost:8790/?q=low'); await page.waitForTimeout(1200);
  await page.click('[data-go="bot"]'); await page.waitForTimeout(300); await page.click('[data-go]');
  const info = await page.evaluate((ar) => {
    const G = window.__G, m = G.match; G.paused = true; window.__step(240 * 3.3);
    const hz = m.hz;
    // put robot 0 on a saw / under the hammer / over the pit to see them act
    if (hz.saws.length) { const s = hz.saws[0]; m.robots[0].body.pos.x = s.x; m.robots[0].body.pos.z = s.z; }
    if (hz.hammer && ar === 'hammer') { m.robots[1].body.pos.x = hz.hammer.zone.x; m.robots[1].body.pos.z = hz.hammer.zone.z; }
    if (hz.pit) { m.fightT = hz.pit.at + 0.1; }
    for (let i = 0; i < 240 * 6; i++) { window.__step(1); if (hz.saws.length && hz.saws[0].up > 0.9) break; }
    const V = window.__V(); V.camMode = 'corner';
    return { saws: hz.saws.map((s) => s.up.toFixed(2)), ham: hz.hammer && hz.hammer.st, pit: hz.pit && hz.pit.open, logs: m.logs.slice(-4).map((l) => l.text) };
  }, ar);
  await page.waitForTimeout(2500); await page.screenshot({ path: `${out}/${ar}.jpg`, quality: 80 });
  console.log(ar, JSON.stringify(info));
}
console.log(errs.join('\n') || 'no errors'); await browser.close();
