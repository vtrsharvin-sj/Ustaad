import { chromium } from 'playwright';
import config from './playwright.config.mjs';
const OUT = 'e2e-ustaad/review/phase2/final';
const browser = await chromium.launch(config.launchOptions);
const errors = [];
for (const [theme, vp, name] of [['dark', { width: 1366, height: 768 }, 'desktop'], ['light', { width: 390, height: 844 }, 'mobile']]) {
  const ctx = await browser.newContext({ viewport: vp });
  await ctx.addInitScript((t) => localStorage.setItem('velxio-theme', t), theme);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${config.baseUrl}/about`);
  await page.waitForSelector('.u-about');
  await page.evaluate(async () => {
    const { progressStore } = await import('/src/ustaad/services/progressStore.ts');
    await progressStore.init(); await progressStore.setOnboarded({}); await progressStore.flush();
  });
  await page.goto(`${config.baseUrl}/`);
  await page.waitForSelector('.u-stat__value');
  await page.keyboard.press('Tab');
  const skipVisible = await page.evaluate(() => { const a = document.activeElement; const r = a.getBoundingClientRect(); return `${a.textContent.trim()} ${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}`; });
  console.log(name, 'first tab stop:', skipVisible);
  await page.screenshot({ path: `${OUT}/focus-skip-${name}-${theme}.png` });
  for (let i = 0; i < (name === 'desktop' ? 7 : 5); i++) await page.keyboard.press('Tab');
  await page.screenshot({ path: `${OUT}/focus-tab-${name}-${theme}.png` });
  // lesson 1 starts in /editor
  await page.goto(`${config.baseUrl}/learn/l1`);
  await page.waitForURL('**/editor', { timeout: 20000 });
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `${OUT}/editor-lesson1-${name}-${theme}.png` });
  await ctx.close();
}
await browser.close();
console.log(errors.length ? errors : 'no page/console errors');
