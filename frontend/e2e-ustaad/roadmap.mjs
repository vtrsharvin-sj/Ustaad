// Task 5.12: roadmap and Learning Path screenshots, overflow, errors and scroll-to-recommended.
// Progress is seeded through the real progress store in a throwaway browser profile (test data).
import fs from 'node:fs';
import { chromium } from 'playwright';
import config from './playwright.config.mjs';

const OUT = 'e2e-ustaad/review/phase2';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch(config.launchOptions);
const errors = [];
const problems = [];

const VPS = [
  ['1920x1080', { width: 1920, height: 1080 }],
  ['1366x768', { width: 1366, height: 768 }],
  ['768x1024', { width: 768, height: 1024 }],
  ['390x844', { width: 390, height: 844 }],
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

async function shoot({ kind, route, vpName, vp, theme, lang, full }) {
  const tag = `${route === '/' ? 'home' : 'learn'}-${kind}-${vpName}-${theme}-${lang}`;
  const ctx = await browser.newContext({ viewport: vp });
  await ctx.addInitScript(([t, l]) => {
    localStorage.setItem('velxio-theme', t);
    const prefs = JSON.parse(localStorage.getItem('ustaad-prefs-v1') || '{}');
    localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ ...prefs, lang: l }));
  }, [theme, lang]);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${tag}: ${e}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${tag}: ${m.text()}`); });
  await seed(page, kind);
  await page.goto(`${config.baseUrl}${route}`);
  await page.waitForSelector('.u-rm');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(900); // smooth scroll to the recommended lesson settles
  const ov = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  if (ov) problems.push(`page overflow ${tag}`);
  // The recommended lesson must be visible on /learn.
  if (route === '/learn') {
    const vis = await page.evaluate(() => {
      const el = document.querySelector('[data-recommended="true"] .ulc');
      if (!el) return 'missing';
      const r = el.getBoundingClientRect();
      return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth ? 'visible' : 'offscreen';
    });
    if (vis !== 'visible') problems.push(`recommended ${vis} ${tag}`);
  }
  await page.screenshot({ path: `${OUT}/roadmap-${tag}.png` });
  if (full) {
    await page.screenshot({ path: `${OUT}/roadmap-${tag}-full.png`, fullPage: true });
  }
  await ctx.close();
}

for (const [vpName, vp] of VPS) {
  for (const theme of ['dark', 'light']) {
    for (const lang of ['en-IN', 'ta-IN']) {
      for (const route of ['/learn', '/']) {
        await shoot({ kind: 'mid', route, vpName, vp, theme, lang, full: vpName === '1366x768' || vpName === '390x844' });
      }
    }
  }
}
// Later-stage learner (level 2 current, level 3 needs only the challenge) and a brand-new learner.
for (const [vpName, vp] of VPS.filter(([n]) => n === '1366x768' || n === '390x844')) {
  for (const theme of ['dark', 'light']) {
    await shoot({ kind: 'adv', route: '/learn', vpName, vp, theme, lang: 'en-IN', full: true });
  }
}
await shoot({ kind: 'new', route: '/learn', vpName: '1366x768', vp: { width: 1366, height: 768 }, theme: 'dark', lang: 'en-IN', full: true });
await shoot({ kind: 'new', route: '/', vpName: '1366x768', vp: { width: 1366, height: 768 }, theme: 'dark', lang: 'en-IN', full: true });
// 360px: no horizontal page overflow on either page.
for (const route of ['/learn', '/']) {
  await shoot({ kind: 'mid', route, vpName: '360x800', vp: { width: 360, height: 800 }, theme: 'dark', lang: 'ta-IN', full: false });
}

// Nav item and /learn/:lessonId still work.
{
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`nav: ${e}`));
  await seed(page, 'new');
  await page.goto(`${config.baseUrl}/`);
  await page.waitForSelector('.u-rm');
  const link = page.locator('nav a[href="/learn"]').first();
  if (!(await link.count())) problems.push('nav has no /learn item');
  else {
    await link.click();
    await page.waitForURL('**/learn');
    await page.waitForSelector('h1');
  }
  await page.goto(`${config.baseUrl}/learn/l1`);
  await page.waitForURL('**/editor', { timeout: 30000 }).catch(() => problems.push('/learn/l1 did not reach the editor'));
  await ctx.close();
}

await browser.close();
console.log('page/console errors:', errors.length ? errors.join('\n') : 'none');
console.log('problems:', problems.length ? problems.join('\n') : 'none');
process.exit(errors.length || problems.length ? 1 : 0);
