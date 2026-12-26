// Checkpoint 6: click every visible control on the Ustaad pages and report what happened.
import { chromium } from 'playwright';
import config from './playwright.config.mjs';
const browser = await chromium.launch(config.launchOptions);
const errors = [];
const report = [];
async function newPage(vp) {
  const ctx = await browser.newContext({ viewport: vp });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${page.url()}: ${e}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${page.url()}: ${m.text()}`); });
  await page.goto(`${config.baseUrl}/about`);
  await page.waitForSelector('.u-about');
  await page.evaluate(async () => {
    const { progressStore } = await import('/src/ustaad/services/progressStore.ts');
    await progressStore.init();
    await progressStore.setOnboarded({});
    await progressStore.flush();
  });
  return page;
}
async function snapshot(page) {
  return page.evaluate(() => JSON.stringify([location.pathname + location.search, document.documentElement.lang, document.documentElement.dataset.theme, document.querySelectorAll('[role=dialog],[role=menu],[role=listbox]').length, document.querySelectorAll('[aria-expanded=true]').length, document.body.innerText.length]));
}
for (const [route, vp] of [['/', { width: 1366, height: 768 }], ['/', { width: 390, height: 844 }], ['/learn', { width: 1366, height: 768 }], ['/learn', { width: 390, height: 844 }], ['/about', { width: 1366, height: 768 }], ['/onboarding', { width: 1366, height: 768 }]]) {
  const page = await newPage(vp);
  await page.goto(`${config.baseUrl}${route}`);
  await page.waitForTimeout(1200);
  const count = await page.locator('a:visible, button:visible, [role=button]:visible').count();
  for (let i = 0; i < count; i++) {
    await page.goto(`${config.baseUrl}${route}`);
    await page.waitForTimeout(500);
    const el = page.locator('a:visible, button:visible, [role=button]:visible').nth(i);
    if (!(await el.count())) continue;
    const label = ((await el.getAttribute('aria-label')) || (await el.innerText()).trim() || (await el.getAttribute('title')) || '?').replace(/\s+/g, ' ').slice(0, 40);
    const href = await el.getAttribute('href');
    const disabled = (await el.isDisabled()) || (await el.getAttribute('aria-disabled')) === 'true';
    if (disabled) { report.push(`${route}@${vp.width} [${label}] disabled`); continue; }
    const before = await snapshot(page);
    try { await el.click({ timeout: 3000 }); } catch (e) { report.push(`${route}@${vp.width} [${label}] CLICK FAILED ${String(e).slice(0, 80)}`); continue; }
    await page.waitForTimeout(500);
    const after = await snapshot(page);
    const popup = page.context().pages().length > 1;
    report.push(`${route}@${vp.width} [${label}] href=${href} ${before === after && !popup ? 'NO OBSERVABLE CHANGE' : 'ok -> ' + (JSON.parse(after)[0])}`);
    for (const p of page.context().pages().slice(1)) await p.close();
  }
  await page.context().close();
}
await browser.close();
console.log(report.join('\n'));
console.log(errors.length ? errors : 'no page/console errors');
