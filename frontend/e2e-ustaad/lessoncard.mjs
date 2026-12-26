// Task 5.11 check: lesson card section of the dev gallery at 1366x768 and 390x844, dark/light, en + ta.
import { chromium } from 'playwright';
import fs from 'node:fs';
import config from './playwright.config.mjs';
const out = 'e2e-ustaad/review/phase2';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch(config.launchOptions);
const errors = [];
let bad = 0;
for (const [name, vp] of [['1366', { width: 1366, height: 768 }], ['390', { width: 390, height: 844 }]]) {
  for (const theme of ['dark', 'light']) {
    for (const lang of ['en-IN', 'ta-IN']) {
      const ctx = await browser.newContext({ viewport: vp });
      await ctx.addInitScript(([t, l]) => {
        localStorage.setItem('velxio-theme', t);
        localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: l }));
      }, [theme, lang]);
      const page = await ctx.newPage();
      page.on('pageerror', (e) => errors.push(String(e)));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      await page.goto(`${config.baseUrl}/ustaad-dev/components`);
      await page.waitForSelector('[data-testid="lessoncard-gallery"] article');
      await page.evaluate(() => document.fonts.ready);
      const ov = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      if (ov) { bad++; console.log('OVERFLOW', name, theme, lang); }
      const grid = page.locator('[data-testid="lessoncard-gallery"]');
      await grid.scrollIntoViewIfNeeded();
      await grid.screenshot({ path: `${out}/lessoncard-${name}-${theme}-${lang}.png` });
      await ctx.close();
    }
  }
}
await browser.close();
console.log(errors.length ? errors : 'no errors', bad ? 'overflow found' : 'no overflow');
