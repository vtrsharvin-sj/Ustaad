// Task 19.9: replay onboarding through the profile menu, plus final refinement screenshots.
// Progress is seeded through the real progress store in throwaway browser profiles (test data).
import fs from 'node:fs';
import { chromium } from 'playwright';
import config from './playwright.config.mjs';
const OUT = 'e2e-ustaad/review/refinement/final';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch(config.launchOptions);
const errors = [];
const problems = [];

async function seed(page) {
  await page.goto(`${config.baseUrl}/about`);
  await page.waitForSelector('.u-about');
  await page.evaluate(async () => {
    const { progressStore } = await import('/src/ustaad/services/progressStore.ts');
    const { LESSONS } = await import('/src/ustaad/lessons/index.ts');
    await progressStore.init();
    await progressStore.setOnboarded({});
    await progressStore.updateProfile({ displayName: 'Priya' });
    const ev = [];
    for (const id of ['l1', 'l2', 'l3']) {
      const l = LESSONS.find((x) => x.id === id);
      l.steps.forEach((_, i) => ev.push({ k: 'step', key: `${id}#${i}`, assisted: false }));
      ev.push({ k: 'quiz', key: `${id}#${l.steps.length - 1}` }, { k: 'lesson', key: id });
    }
    ev.push({ k: 'step', key: 'l4#0', assisted: false }, { k: 'step', key: 'l4#1', assisted: false });
    await progressStore.recordEvents(ev);
    await progressStore.flush();
    const prefs = JSON.parse(localStorage.getItem('ustaad-prefs-v1') || '{}');
    localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ ...prefs, lastLesson: { id: 'l4', step: 2 } }));
  });
}
const mainText = (page) => page.evaluate(() => document.querySelector('main')?.innerText.replace(/\s+/g, ' ').trim());

// ---- Part 1: replay onboarding via the profile menu
if (!process.env.SKIP_REPLAY) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`replay: ${e}`));
  await seed(page);
  await page.goto(`${config.baseUrl}/`);
  await page.waitForSelector('.u-cm__row');
  await page.waitForTimeout(600);
  const before = await mainText(page);
  const prefsBefore = await page.evaluate(() => JSON.parse(localStorage.getItem('ustaad-prefs-v1')));
  await page.locator('button.u-profile').click();
  await page.getByRole('menuitem', { name: /replay onboarding/i }).click();
  await page.waitForURL((u) => u.pathname === '/onboarding' && u.search.includes('replay=1'));
  await page.waitForSelector('.u-onb__welcome svg');
  await page.screenshot({ path: `${OUT}/replay-menu-1.png` });
  for (let i = 0; i < 3; i++) await page.locator('.u-onb__nav .uc-btn--primary').click();
  await page.locator('.u-onb__nav .uc-btn--primary').click();
  await page.waitForURL((u) => u.pathname === '/');
  await page.waitForSelector('.u-cm__row');
  await page.waitForTimeout(600);
  const after = await mainText(page);
  const prefsAfter = await page.evaluate(() => JSON.parse(localStorage.getItem('ustaad-prefs-v1')));
  if (before !== after) problems.push(`replay via menu changed the dashboard:\n${before}\n${after}`);
  if (JSON.stringify(prefsBefore.lastLesson) !== JSON.stringify(prefsAfter.lastLesson)) problems.push('replay changed lastLesson');
  console.log('replay: dashboard text unchanged =', before === after, '| lastLesson', JSON.stringify(prefsAfter.lastLesson));
  console.log('replay dashboard:', after.slice(0, 160));
  await ctx.close();
}

// ---- Part 2: screenshots
const SHOTS = [
  ['dashboard', '/', '.u-cm__row', [['1366', 1366, 768], ['1920', 1920, 1080], ['390', 390, 844], ['360', 360, 800]]],
  ['learn', '/learn', '.u-mc', [['1366', 1366, 768], ['390', 390, 844], ['1920', 1920, 1080], ['360', 360, 800]]],
];
for (const theme of ['dark', 'light']) {
  for (const lang of ['en-IN', 'hi-IN', 'ta-IN']) {
    const l2 = lang.slice(0, 2);
    for (const [kind, route, ready, vps] of SHOTS) {
      for (const [vn, w, h] of vps) {
        const tag = `${kind}-${vn}-${theme}-${l2}`;
        const ctx = await browser.newContext({ viewport: { width: w, height: h } });
        await ctx.addInitScript(([t, l]) => {
          localStorage.setItem('velxio-theme', t);
          const prefs = JSON.parse(localStorage.getItem('ustaad-prefs-v1') || '{}');
          localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ ...prefs, lang: l }));
        }, [theme, lang]);
        const page = await ctx.newPage();
        page.on('pageerror', (e) => errors.push(`${tag}: ${e}`));
        await seed(page);
        await page.goto(`${config.baseUrl}${route}`);
        await page.waitForSelector(ready);
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(500);
        if (await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)) problems.push(`overflow ${tag}`);
        await page.screenshot({ path: `${OUT}/${tag}.png` });
        if (kind === 'learn') {
          const t = page.locator('#level-1 .u-mc__toggle');
          if ((await t.getAttribute('aria-expanded')) !== 'true') await t.click();
          await page.locator('#level-1 .u-tl').scrollIntoViewIfNeeded();
          await page.waitForTimeout(250);
          await page.screenshot({ path: `${OUT}/topics-${vn}-${theme}-${l2}.png` });
        }
        await ctx.close();
      }
    }
  }
}
await browser.close();
console.log('errors:', errors.length ? errors : 'none');
console.log('problems:', problems.length ? problems : 'none');
process.exit(errors.length || problems.length ? 1 : 0);
