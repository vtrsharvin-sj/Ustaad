// Scratch probe: measures the tutor's scroll-area height on a phone. usage: node e2e-ustaad/probe-tutor-mobile.mjs [id] [lang] [real]
import { chromium } from 'playwright';
import config from './playwright.config.mjs';
const id = process.argv[2] ?? 'l1';
const lang = process.argv[3] ?? 'en-IN';
const real = process.argv[4] === 'real';
const browser = await chromium.launch(config.launchOptions);
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
await ctx.addInitScript((l) => {
  localStorage.setItem('velxio-theme', 'dark');
  localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: l }));
  localStorage.setItem('ustaad-onboarded', '1');
}, lang);
if (!real) await ctx.route('**/api/ustaad/**', (r) => r.request().url().includes('health') ? r.fulfill({ json: { ai_available: true } }) : r.fulfill({ status: 503, json: {} }));
const page = await ctx.newPage();
await page.goto(`${config.baseUrl}/about`);
await page.evaluate(async () => {
  const { progressStore } = await import('/src/ustaad/services/progressStore.ts');
  await progressStore.init(); await progressStore.setOnboarded({}); await progressStore.flush();
});
await page.goto(`${config.baseUrl}/learn/${id}`);
await page.waitForSelector('[data-testid="workspace-topbar"]', { state: 'attached', timeout: 60000 });
await page.locator('[data-testid="mobile-tabs"] [data-tab="tutor"]').click().catch(() => {});
await page.waitForSelector('[data-testid="tutor-panel"] [data-testid="step-card"]', { timeout: 60000 });
await page.waitForTimeout(1500);
const m = await page.evaluate(() => {
  const q = (s) => document.querySelector(s);
  const h = (s) => { const e = q(s); return e ? Math.round(e.getBoundingClientRect().height) : null; };
  const top = (s) => { const e = q(s); return e ? Math.round(e.getBoundingClientRect().top) : null; };
  return {
    topbar: h('[data-testid="workspace-topbar"]'),
    tabs: h('[data-testid="mobile-tabs"]'),
    header: h('.u-tutor__header'), status: h('.u-tutor__status'), body: h('.u-tutor__body, .ustaad-chat-area'),
    footer: h('.u-tutor__footer'), aiNotice: h('[data-testid="ai-status-notice"]'),
    panelTop: top('[data-testid="tutor-panel"]'), panel: h('[data-testid="tutor-panel"]'),
    scrollEl: [...document.querySelectorAll('[data-testid="tutor-panel"] *')].filter((e) => getComputedStyle(e).overflowY === 'auto' && e.clientHeight > 0).map((e) => `${e.className}:${e.clientHeight}`),
  };
});
console.log(JSON.stringify(m, null, 1));
await page.screenshot({ path: `e2e-ustaad/review/probe-${id}.png` });
await browser.close();
