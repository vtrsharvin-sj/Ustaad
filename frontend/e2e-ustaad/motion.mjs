// Task 3.3 check: Ustaad motion classes animate normally and switch off under reduced motion.
// Loads motion.css directly into a blank page, so no dev server is needed.
import fs from 'node:fs';
import { chromium } from 'playwright';
import config from './playwright.config.mjs';

const css = fs.readFileSync(new URL('../src/ustaad/design/motion.css', import.meta.url), 'utf8');
const html = `<style>${css}</style><div id="p" class="u-pulse">x</div><div id="f" class="u-fade-in">x</div>
<div id="l" class="u-lift">x</div>`;
const browser = await chromium.launch(config.launchOptions);
let ok = true;
for (const reducedMotion of ['no-preference', 'reduce']) {
  const ctx = await browser.newContext({ reducedMotion });
  const page = await ctx.newPage();
  await page.setContent(html);
  const r = await page.evaluate(() => {
    const cs = (id) => getComputedStyle(document.getElementById(id));
    return {
      pulse: cs('p').animationName, fade: cs('f').animationName,
      liftTransition: cs('l').transitionDuration,
      dur: getComputedStyle(document.documentElement).getPropertyValue('--u-dur').trim(),
    };
  });
  const expectNone = reducedMotion === 'reduce';
  const pass = expectNone
    ? r.pulse === 'none' && r.fade === 'none' && r.dur === '0ms' && /^0s/.test(r.liftTransition)
    : r.pulse === 'u-pulse' && r.fade === 'u-fade-in' && r.dur === '200ms';
  ok = ok && pass;
  console.log(pass ? 'PASS' : 'FAIL', reducedMotion, JSON.stringify(r));
  await ctx.close();
}
await browser.close();
process.exit(ok ? 0 : 1);
