// Task 3.7 check: screenshots of /ustaad-dev/components at 1366x768 and 390x844, dark and light.
// Needs the Vite dev server (default http://localhost:5173).
import { chromium } from 'playwright';
import config from './playwright.config.mjs';

const browser = await chromium.launch(config.launchOptions);
const errors = [];
let ok = true;
for (const [name, vp] of [['desktop', { width: 1366, height: 768 }], ['mobile', { width: 390, height: 844 }]]) {
  for (const theme of ['dark', 'light']) {
    const ctx = await browser.newContext({ viewport: vp });
    await ctx.addInitScript((t) => localStorage.setItem('velxio-theme', t), theme);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(`${config.baseUrl}/ustaad-dev/components`);
    await page.waitForSelector('h1');
    await page.evaluate(() => document.fonts.ready);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    if (overflow) { ok = false; console.log('FAIL overflow', name, theme); }
    await page.screenshot({ path: `e2e-ustaad/out-gallery-${name}-${theme}.png`, fullPage: true });
    if (name === 'desktop') {
      // Interactive states: focus ring, tooltip, dialog, toast.
      await page.keyboard.press('Tab');
      await page.getByRole('button', { name: 'Open dialog' }).click();
      await page.screenshot({ path: `e2e-ustaad/out-gallery-dialog-${theme}.png` });
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Success toast' }).click();
      await page.getByRole('button', { name: 'Error toast' }).click();
      await page.getByRole('button', { name: 'Run simulation' }).focus();
      await page.screenshot({ path: `e2e-ustaad/out-gallery-states-${theme}.png` });
    }
    await ctx.close();
  }
}
await browser.close();
console.log('console/page errors:', errors.length ? errors.join('\n') : 'none');
process.exit(ok && errors.length === 0 ? 0 : 1);
