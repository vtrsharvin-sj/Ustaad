// Phase 0 checkpoint: Velxio example and lessons 1 and 44 compile and run, with zero page errors.
import { chromium } from 'playwright';
import config from './playwright.config.mjs';

const browser = await chromium.launch(config.launchOptions);
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [];
const compiles = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('response', async (r) => {
  if (r.url().includes('/api/compile')) {
    let body = '';
    try { body = await r.text(); } catch { /* ignore */ }
    compiles.push({ status: r.status(), success: /"success"\s*:\s*true/.test(body), body: body.slice(0, 160).replace(/\s+/g, ' ') });
  }
});

const closeStarter = async () => {
  const overlay = page.locator('.new-project-overlay').first();
  if (await overlay.waitFor({ timeout: 6000 }).then(() => true, () => false)) {
    await page.keyboard.press('Escape');
    await overlay.waitFor({ state: 'detached', timeout: 5000 });
  }
};
const runAndCheck = async (label) => {
  const before = compiles.length;
  await page.locator('.tb-btn-run').first().click();
  await page.locator('.tb-btn-stop:not([disabled])').first().waitFor({ timeout: 120000 });
  await page.waitForTimeout(3000);
  const c = compiles.slice(before);
  console.log(`${label}: stop enabled, compile responses=${JSON.stringify(c)}`);
  // Compile is a job: submit and running polls report success:false; the last poll must be done+success.
  const ok = c.length > 0 && c.every((x) => x.status === 200) && c[c.length - 1].success;
  await page.locator('.tb-btn-stop').first().click();
  await page.waitForTimeout(500);
  return ok;
};

let failed = false;
// 1. Velxio example
await page.goto(`${config.baseUrl}/example/blink-led`, { waitUntil: 'load' });
await page.waitForSelector('.tb-btn-run', { timeout: 60000 });
if (!(await runAndCheck('velxio example blink-led'))) failed = true;
await page.screenshot({ path: 'e2e-ustaad/out-cp-example.png' });

// 2. Lessons
await page.goto(`${config.baseUrl}/editor`, { waitUntil: 'load' });
await page.waitForSelector('.ustaad-dock, .ustaad-toggle-btn', { timeout: 30000 });
await closeStarter();
for (const num of [1, 44]) {
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('ustaad:open-picker')));
  const level = Math.ceil(num / 10);
  await page.getByRole('button', { name: new RegExp(`^Module ${level}`) }).click();
  const cb = page.getByRole('checkbox', { name: /Unlock all/ });
  if (!(await cb.isChecked())) await cb.check();
  await page.locator('button', { hasText: new RegExp(`^L${num}(?:Uno|Nano|Mega|ESP32|Pico)`) }).first().click();
  await page.waitForSelector('.ustaad-step-card', { timeout: 60000 });
  await page.waitForTimeout(2000);
  if (!(await runAndCheck(`lesson ${num}`))) failed = true;
  await page.screenshot({ path: `e2e-ustaad/out-cp-lesson${num}.png` });
}
console.log('page errors:', errors.length, errors.slice(0, 3));
await browser.close();
process.exit(failed || errors.length ? 1 : 0);


