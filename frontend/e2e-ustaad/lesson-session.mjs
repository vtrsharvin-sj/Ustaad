// Task 1.14 check: the lesson session survives mount timing, reloads, quick switches and step changes.
import { chromium } from 'playwright';
import config from './playwright.config.mjs';

const browser = await chromium.launch(config.launchOptions);
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [];
const aborted = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && /createPortal|TypeError/.test(m.text())) errors.push(m.text()); });
page.on('requestfailed', (r) => { if (r.url().includes('/api/ustaad/')) aborted.push(`${r.url()} ${r.failure()?.errorText}`); });

const results = [];
const check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${extra}`); };

async function closeStarter() {
  if (await page.locator('.new-project-overlay').first().waitFor({ timeout: 8000 }).then(() => true, () => false)) {
    await page.keyboard.press('Escape');
    await page.locator('.new-project-overlay').first().waitFor({ state: 'detached', timeout: 5000 });
  }
}
async function pickLesson(num) {
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('ustaad:open-picker')));
  const level = Math.ceil(num / 10);
  await page.getByRole('button', { name: new RegExp(`^Module ${level}`) }).click();
  const cb = page.getByRole('checkbox');
  if (!(await cb.isChecked())) await cb.check();
  await page.locator('button', { hasText: new RegExp(`^T${num}(?:Uno|Nano|Mega|ESP32|Pico)`) }).first().click();
}
const titleText = () => page.locator('.ustaad-lesson-title').first().innerText();
const stepCount = () => page.locator('.ustaad-step-count').first().innerText();
const welcome = () => page.locator('.ustaad-welcome').count();

await page.goto(`${config.baseUrl}/editor`, { waitUntil: 'load' });
await page.waitForSelector('.ustaad-dock, .ustaad-toggle-btn', { timeout: 30000 });
await closeStarter();
check('no second React root', (await page.locator('#ustaad-root').count()) === 0);
check('welcome shown before any lesson', (await welcome()) === 1);

// 1. Selecting lesson 1 never shows the welcome screen.
await pickLesson(1);
await page.waitForSelector('.ustaad-step-card', { timeout: 60000 });
check('lesson 1 shows, no welcome', (await welcome()) === 0 && (await titleText()).includes('Topic 1'));
const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('ustaad-prefs-v1') || '{}').lastLesson);
check('prefs.lastLesson saved', saved?.id === 'l1' && saved.step === 0, JSON.stringify(saved));

// 2. Move to step 2 and reload: same step, no welcome.
await page.locator('.ustaad-next-btn').first().click();
await page.waitForFunction(() => document.querySelector('.ustaad-step-count')?.textContent?.includes('Step 2'));
await page.reload({ waitUntil: 'load' });
await page.waitForSelector('.ustaad-dock, .ustaad-toggle-btn', { timeout: 30000 });
await closeStarter();
await page.waitForSelector('.ustaad-step-count', { timeout: 15000 });
check('reload resumes step 2', (await stepCount()).includes('Step 2') && (await titleText()).includes('Topic 1') && (await welcome()) === 0, await stepCount());

// 3. Quick switch: only the second lesson shows.
await pickLesson(1);
await page.evaluate(() => window.dispatchEvent(new CustomEvent('ustaad:open-picker')));
await page.getByRole('button', { name: /^Module 1/ }).click();
await page.locator('button', { hasText: /^T2(?:Uno|Nano|Mega|ESP32|Pico)/ }).first().click();
await page.waitForTimeout(4000);
check('quick switch ends on lesson 2', (await titleText()).includes('Topic 2'), (await titleText()).replace(/\s+/g, ' '));

// 4. Step change aborts in-flight fetches: hang the translate call, change step.
await page.route('**/api/ustaad/translate', () => { /* never answered */ });
await page.locator('.ustaad-lang-btn', { hasText: 'हि' }).click();
await page.waitForTimeout(500);
const before = aborted.length;
await page.locator('.ustaad-next-btn').first().click().catch(async () => {
  await page.locator('.ustaad-step-dot').nth(1).click();
});
await page.waitForTimeout(800);
check('step change aborted pending translate', aborted.length > before, aborted.slice(-2).join(' | '));
await page.screenshot({ path: 'e2e-ustaad/out-lesson-session.png' });

console.log('page errors:', errors.length, errors.slice(0, 3));
await browser.close();
process.exit(results.every(Boolean) && errors.length === 0 ? 0 : 1);
