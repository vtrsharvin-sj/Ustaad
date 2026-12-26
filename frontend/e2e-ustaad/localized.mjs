// Task 19.3: Tamil and Hindi dashboard + /learn screenshots at 1366x768 and 390x844.
import fs from 'node:fs';
import { chromium } from 'playwright';
import config from './playwright.config.mjs';

const OUT = 'e2e-ustaad/review/refinement';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch(config.launchOptions);
const errors = [];
const problems = [];
const VPS = [['1366x768', { width: 1366, height: 768 }], ['390x844', { width: 390, height: 844 }]];

for (const lang of ['ta-IN', 'hi-IN']) {
  for (const [vpName, vp] of VPS) {
    const ctx = await browser.newContext({ viewport: vp });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`${lang} ${vpName}: ${e.message}`));
    await page.goto(`${config.baseUrl}/about`);
    await page.waitForSelector('.u-about');
    await page.evaluate(async (lang) => {
      const { progressStore } = await import('/src/ustaad/services/progressStore.ts');
      await progressStore.init();
      await progressStore.setOnboarded({});
      await progressStore.flush();
      const prefs = JSON.parse(localStorage.getItem('ustaad-prefs-v1') || '{}');
      localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ ...prefs, lang }));
    }, lang);
    for (const [route, sel, name] of [['/', '.u-hero', 'dashboard'], ['/learn', '.ulc', 'learn']]) {
      await page.goto(`${config.baseUrl}${route}`);
      await page.waitForSelector(sel, { timeout: 15000 });
      await page.waitForTimeout(600);
      const info = await page.evaluate(() => ({
        over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        titles: [...document.querySelectorAll('.ulc__title, .u-hero__lesson')].slice(0, 4).map((n) => n.textContent),
        marker: document.querySelectorAll('[data-testid="english-marker"]').length,
        html: document.documentElement.lang,
      }));
      console.log(lang, vpName, name, JSON.stringify(info));
      if (info.over > 0) problems.push(`${lang} ${vpName} ${name}: overflow ${info.over}`);
      if (info.marker) problems.push(`${lang} ${vpName} ${name}: unexpected English marker`);
      const tag = lang === 'ta-IN' ? 'ta' : 'hi';
      await page.screenshot({ path: `${OUT}/localized-${tag}-${name}-${vpName}.png`, fullPage: false });
    }
    await ctx.close();
  }
}
await browser.close();
console.log('page errors:', errors.length ? errors : 'none');
console.log('problems:', problems.length ? problems : 'none');
