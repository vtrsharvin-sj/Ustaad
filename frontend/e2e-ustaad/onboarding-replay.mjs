// Task 19.8: replay onboarding keeps data, avatar is 112px (desktop) / 88px (mobile).
import fs from 'node:fs';
import { chromium } from 'playwright';
import config from './playwright.config.mjs';
const OUT = 'e2e-ustaad/review/refinement';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch(config.launchOptions);
const errors = [];
const problems = [];
const VPS = [['1366', { width: 1366, height: 768 }, 112], ['390', { width: 390, height: 844 }, 88]];
for (const [name, vp, avatar] of VPS) {
  const ctx = await browser.newContext({ viewport: vp });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${name}: ${e}`));
  // Onboard through the real flow, then complete Topic 1 content is not needed: skip gives a real onboarded profile.
  await page.goto(`${config.baseUrl}/`);
  await page.waitForURL('**/onboarding');
  await page.waitForSelector('.u-onb__welcome svg');
  const box = await page.locator('.u-onb__welcome svg').first().boundingBox();
  if (Math.round(box.width) !== avatar) problems.push(`${name}: avatar ${box.width} != ${avatar}`);
  await page.locator('.u-onb__top button').click();
  await page.waitForURL((u) => u.pathname === "/");
  await page.waitForSelector('.u-root:not(.u-onb) main, .u-shell main', { timeout: 10000 }).catch(() => {}); await page.waitForTimeout(800);
  const stats = async () => page.evaluate(() => document.querySelector('main')?.innerText.replace(/\s+/g, ' ').slice(0, 400));
  const before = await stats();
  const storeBefore = await page.evaluate(() => localStorage.getItem('ustaad-prefs-v1'));
  await page.screenshot({ path: `${OUT}/onboarding-replay-${name}-0-dashboard.png` });

  // Open replay from the profile menu (desktop) or directly.
  await page.goto(`${config.baseUrl}/onboarding?replay=1`);
  await page.waitForSelector('.u-onb__welcome svg');
  await page.screenshot({ path: `${OUT}/onboarding-replay-${name}-1.png` });
  for (let i = 0; i < 3; i++) await page.locator('.u-onb__nav .uc-btn--primary').click();
  await page.screenshot({ path: `${OUT}/onboarding-replay-${name}-4.png` });
  await page.locator('.u-onb__nav .uc-btn--primary').click();
  await page.waitForURL((u) => u.pathname === "/");
  await page.waitForSelector('.u-root:not(.u-onb) main, .u-shell main', { timeout: 10000 }).catch(() => {}); await page.waitForTimeout(800);
  const after = await stats();
  if (before !== after) problems.push(`${name}: dashboard changed\n${before}\n${after}`);
  const storeAfter = await page.evaluate(() => JSON.parse(localStorage.getItem('ustaad-prefs-v1')));
  if (JSON.stringify(storeAfter.lastLesson) !== JSON.stringify(JSON.parse(storeBefore).lastLesson)) problems.push(`${name}: lastLesson changed`);
  await page.screenshot({ path: `${OUT}/onboarding-replay-${name}-5-dashboard.png` });
  await ctx.close();
}
await browser.close();
console.log('errors:', errors, 'problems:', problems);
process.exit(errors.length || problems.length ? 1 : 0);
