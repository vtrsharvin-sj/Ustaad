// Task 1.5 check: lessons 1 and 44 start from the interim picker and show their step text.
import { chromium } from 'playwright';
import config from './playwright.config.mjs';

const browser = await chromium.launch(config.launchOptions);
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && /createPortal|TypeError/.test(m.text())) errors.push(m.text()); });

let failed = false;
await page.goto(`${config.baseUrl}/editor`, { waitUntil: 'load' });
await page.waitForSelector('.ustaad-dock, .ustaad-toggle-btn', { timeout: 30000 });
// Pristine /editor shows Velxio's own starter picker; close it like a learner would.
if (await page.locator('.new-project-overlay').first().waitFor({ timeout: 8000 }).then(() => true, () => false)) {
  await page.keyboard.press('Escape');
  await page.locator('.new-project-overlay').first().waitFor({ state: 'detached', timeout: 5000 });
}
for (const [num, expectBoardText] of [[1, 'What is an LED?'], [44, null]]) {
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('ustaad:open-picker')));
  const level = num <= 10 ? 1 : num <= 20 ? 2 : num <= 30 ? 3 : num <= 40 ? 4 : 5;
  await page.getByRole('button', { name: new RegExp(`^Module ${level}`) }).click();
  await page.getByRole('checkbox').check();
  const card = page.locator('button', { hasText: new RegExp(`^T${num}(?:Uno|Nano|Mega|ESP32|Pico)`) }).first();
  await card.waitFor({ timeout: 10000 });
  const title = (await card.innerText()).split('\n').slice(-2)[0];
  await card.click();
  await page.waitForSelector('.ustaad-step-card', { timeout: 60000 });
  const heading = await page.locator('.ustaad-step-head').first().innerText();
  const body = await page.locator('.ustaad-step-card').first().innerText();
  const mega = num === 44 ? await page.evaluate(() => document.body.innerText.includes('Mega')) : true;
  console.log(`L${num} card="${title}" panel heading="${heading.replace(/\s+/g, ' ').trim()}" bodyLen=${body.length} mega=${mega}`);
  if (body.length < 40) failed = true;
  if (expectBoardText && !(await page.locator('.ustaad-lesson-title').first().innerText()).includes(expectBoardText)) failed = true;
}
console.log('page errors:', errors.length, errors.slice(0, 3));
await page.screenshot({ path: 'e2e-ustaad/out-lesson44.png' });
await browser.close();
process.exit(failed || errors.length ? 1 : 0);

