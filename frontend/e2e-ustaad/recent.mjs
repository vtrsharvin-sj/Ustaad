// Task 5.13: recent projects section screenshots (empty state) with overflow check.
import fs from 'node:fs';
import { chromium } from 'playwright';
import config from './playwright.config.mjs';
const OUT = 'e2e-ustaad/review/phase2';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch(config.launchOptions);
const errors = [];
for (const [vpName, vp] of [['1366x768', { width: 1366, height: 768 }], ['390x844', { width: 390, height: 844 }]]) {
  for (const theme of ['dark', 'light']) {
    const ctx = await browser.newContext({ viewport: vp });
    await ctx.addInitScript((t) => {
      localStorage.setItem('velxio-theme', t);
      const p = JSON.parse(localStorage.getItem('ustaad-prefs-v1') || '{}');
      localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ ...p, lang: 'en-IN' }));
    }, theme);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`${config.baseUrl}/about`);
    await page.waitForSelector('.u-about');
    await page.evaluate(async () => {
      const { progressStore } = await import('/src/ustaad/services/progressStore.ts');
      await progressStore.init();
      await progressStore.setOnboarded({});
      await progressStore.flush();
    });
    await page.goto(`${config.baseUrl}/`);
    const sec = page.locator('.u-recent');
    await sec.waitFor();
    await page.waitForSelector('.uc-empty');
    await sec.scrollIntoViewIfNeeded();
    const over = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    if (over) errors.push(`overflow ${vpName} ${theme}`);
    await page.evaluate(() => { window.scrollTo(0, document.body.scrollHeight); document.querySelectorAll('*').forEach((e) => { if (e.scrollHeight > e.clientHeight + 50 && getComputedStyle(e).overflowY !== 'visible') e.scrollTop = e.scrollHeight; }); });
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${OUT}/recent-empty-${vpName}-${theme}.png` });
    await ctx.close();
  }
}
await browser.close();
console.log(errors.length ? errors.join('\n') : 'OK no errors');

