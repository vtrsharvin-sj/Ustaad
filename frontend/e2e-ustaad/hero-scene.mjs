// Task 19.4: dashboard screenshots with the composed hero scene (1366x768, dark and light).
import fs from 'node:fs';
import { chromium } from 'playwright';
import config from './playwright.config.mjs';

const OUT = 'e2e-ustaad/review/refinement';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch(config.launchOptions);
const errors = [];
for (const theme of ['dark', 'light']) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await ctx.addInitScript((t) => localStorage.setItem('velxio-theme', t), theme);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${config.baseUrl}/about`);
  await page.waitForSelector('.u-about');
  await page.evaluate(async () => {
    const { progressStore } = await import('/src/ustaad/services/progressStore.ts');
    const { LESSONS } = await import('/src/ustaad/lessons/index.ts');
    await progressStore.init();
    await progressStore.setOnboarded({});
    await progressStore.updateProfile({ displayName: 'Priya' });
    const ev = [];
    for (const id of ['l1', 'l2']) {
      const l = LESSONS.find((x) => x.id === id);
      l.steps.forEach((_, i) => ev.push({ k: 'step', key: `${id}#${i}`, assisted: false }));
      ev.push({ k: 'quiz', key: `${id}#${l.steps.length - 1}` }, { k: 'lesson', key: id });
    }
    await progressStore.recordEvents(ev);
    await progressStore.flush();
  });
  await page.goto(`${config.baseUrl}/`);
  await page.waitForSelector('.u-scene');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/illustrations-dashboard-1366-${theme}.png` });
  await ctx.close();
}
await browser.close();
console.log(errors.length ? `errors:\n${errors.join('\n')}` : 'ok, no errors');
