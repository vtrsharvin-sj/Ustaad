import { chromium } from 'playwright';
import config from './playwright.config.mjs';
const w = Number(process.argv[2] ?? 1366);
const mode = process.argv[3] ?? 'beginner';
const browser = await chromium.launch(config.launchOptions);
const page = await browser.newPage({ viewport: { width: w, height: 768 } });
await page.goto(config.baseUrl + '/ustaad-dev/workspace?mode=' + mode);
await page.waitForSelector(`.app[data-workspace-mode="${mode}"]`, { timeout: 30000 });
await page.waitForTimeout(2500);
const list = await page.evaluate(() => {
  const sel = 'a[href],button,input,select,textarea,[tabindex],summary';
  return [...document.querySelectorAll(sel)]
    .filter((e) => !e.disabled && e.tabIndex >= 0 && !e.closest('[inert]') && e.checkVisibility({ visibilityProperty: true }))
    .map((e) => `${e.tagName.toLowerCase()}|${(e.getAttribute('aria-label') || e.getAttribute('title') || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50)}|${e.className?.toString().slice(0, 40)}|in:${e.closest('[class]')?.className?.toString().slice(0, 30)}`);
});
console.log(list.join('\n'));
await browser.close();
