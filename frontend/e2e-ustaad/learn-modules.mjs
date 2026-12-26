// Task 19.6: module overview screenshots and checks on /learn.
// Progress is seeded through the real progress store in a throwaway browser profile (test data).
import fs from 'node:fs';
import { chromium } from 'playwright';
import config from './playwright.config.mjs';

const OUT = 'e2e-ustaad/review/refinement';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch(config.launchOptions);
const errors = [];
const problems = [];

const VPS = [
  ['1920x1080', { width: 1920, height: 1080 }],
  ['1366x768', { width: 1366, height: 768 }],
  ['390x844', { width: 390, height: 844 }],
  ['360x800', { width: 360, height: 800 }],
];

async function seed(page, kind) {
  await page.goto(`${config.baseUrl}/about`);
  await page.waitForSelector('.u-about');
  await page.evaluate(async (kind) => {
    const { progressStore } = await import('/src/ustaad/services/progressStore.ts');
    const { LESSONS } = await import('/src/ustaad/lessons/index.ts');
    await progressStore.init();
    await progressStore.setOnboarded({});
    const done = (ids) => {
      const ev = [];
      for (const id of ids) {
        const l = LESSONS.find((x) => x.id === id);
        l.steps.forEach((_, i) => ev.push({ k: 'step', key: `${id}#${i}`, assisted: false }));
        ev.push({ k: 'quiz', key: `${id}#${l.steps.length - 1}` }, { k: 'lesson', key: id });
      }
      return ev;
    };
    const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => `l${a + i}`);
    let last = null;
    if (kind === 'mid') {
      await progressStore.recordEvents([
        ...done(['l1', 'l2', 'l3']),
        { k: 'step', key: 'l4#0', assisted: false },
        { k: 'step', key: 'l4#1', assisted: false },
      ]);
      last = { id: 'l4', step: 2 };
    } else if (kind === 'adv') {
      await progressStore.recordEvents([
        ...done([...range(1, 10), ...range(11, 17)]),
        { k: 'step', key: 'l18#0', assisted: false },
      ]);
      last = { id: 'l18', step: 1 };
    }
    await progressStore.flush();
    if (last) {
      const prefs = JSON.parse(localStorage.getItem('ustaad-prefs-v1') || '{}');
      localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ ...prefs, lastLesson: last }));
    }
  }, kind);
}

async function shoot({ vpName, vp, theme, lang }) {
  const tag = `${vpName}-${theme}-${lang}`;
  const ctx = await browser.newContext({ viewport: vp });
  await ctx.addInitScript(([t, l]) => {
    localStorage.setItem('velxio-theme', t);
    const prefs = JSON.parse(localStorage.getItem('ustaad-prefs-v1') || '{}');
    localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ ...prefs, lang: l }));
  }, [theme, lang]);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${tag}: ${e}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${tag}: ${m.text()}`); });
  await seed(page, 'mid');
  await page.goto(`${config.baseUrl}/learn`);
  await page.waitForSelector('.u-mc');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  const m = await page.evaluate(() => {
    const out = { overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth, small: [], clipped: [] };
    for (const el of document.querySelectorAll('.u-mc__cta, .u-mc__toggle, a.u-tl__link')) {
      const r = el.getBoundingClientRect();
      if (r.height && r.height < 44) out.small.push(el.className + ':' + Math.round(r.height));
    }
    for (const el of document.querySelectorAll('.u-mc *')) {
      if (el.closest('[hidden]')) continue;
      if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline' && getComputedStyle(el).overflow !== 'visible') out.clipped.push(el.className);
    }
    return out;
  });
  if (m.overflow) problems.push(`page overflow ${tag}`);
  if (m.small.length) problems.push(`small targets ${tag}: ${m.small.slice(0, 3)}`);
  if (m.clipped.length) problems.push(`clipped ${tag}: ${m.clipped.slice(0, 3)}`);
  await page.screenshot({ path: `${OUT}/learn-${tag}.png` });
  await page.screenshot({ path: `${OUT}/learn-${tag}-full.png`, fullPage: true });
  // Expand the locked module 2 to show locked topic rows.
  await page.click('#level-2 .u-mc__toggle');
  await page.locator('#level-2').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${OUT}/learn-${tag}-locked-open.png` });
  await ctx.close();
}
for (const [vpName, vp] of VPS) {
  for (const theme of ['dark', 'light']) {
    for (const lang of ['en-IN', 'hi-IN', 'ta-IN']) {
      await shoot({ vpName, vp, theme, lang });
    }
  }
}
await browser.close();
console.log('errors:', errors.length ? errors : 'none');
console.log('problems:', problems.length ? problems : 'none');
