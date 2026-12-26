// Task 3.13 check: About page screenshots at 1366x768 and 390x844 (dark/light), overflow and errors.
import { chromium } from 'playwright';
import config from './playwright.config.mjs';
const browser = await chromium.launch(config.launchOptions);
const errors = [];
let bad = 0;
for (const [name, vp] of [['1366', { width: 1366, height: 768 }], ['390', { width: 390, height: 844 }]]) {
  for (const theme of ['dark', 'light']) {
    for (const lang of ['en-IN', 'ta-IN']) {
      if (lang === 'ta-IN' && theme === 'light') continue;
      const ctx = await browser.newContext({ viewport: vp });
      await ctx.addInitScript(([t, l]) => {
        localStorage.setItem('velxio-theme', t);
        localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: l }));
      }, [theme, lang]);
      const page = await ctx.newPage();
      page.on('pageerror', (e) => errors.push(String(e)));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      await page.goto(`${config.baseUrl}/about`);
      await page.waitForSelector('.u-about');
      await page.evaluate(() => document.fonts.ready);
      const ov = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      if (ov) { bad++; console.log('OVERFLOW', name, theme, lang); }
      await page.screenshot({ path: `e2e-ustaad/out-about-${name}-${theme}-${lang}.png`, fullPage: true });
      await ctx.close();
    }
  }
}
await browser.close();
console.log(errors.length ? errors : 'no errors', bad ? 'overflow found' : 'no overflow');
