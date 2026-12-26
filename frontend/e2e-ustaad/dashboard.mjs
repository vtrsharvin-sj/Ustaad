// Task 5.10: dashboard screenshots (new learner, active learner, Tamil, all done), overflow and errors.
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
const SCENARIOS = [
  { id: 'new', lang: 'en-IN', seed: 'new' },
  { id: 'active', lang: 'en-IN', seed: 'active' },
  { id: 'active', lang: 'ta-IN', seed: 'active' },
];

async function seed(page, kind, lang) {
  await page.goto(`${config.baseUrl}/about`);
  await page.waitForSelector('.u-about');
  await page.evaluate(async ([kind, lang]) => {
    const { progressStore } = await import('/src/ustaad/services/progressStore.ts');
    const { LESSONS } = await import('/src/ustaad/lessons/index.ts');
    await progressStore.init();
    await progressStore.setOnboarded({});
    if (kind === 'active') {
      await progressStore.updateProfile({ displayName: lang === 'ta-IN' ? 'அன்பு' : 'Priya' });
      const ev = [];
      for (const id of ['l1', 'l2']) {
        const l = LESSONS.find((x) => x.id === id);
        l.steps.forEach((_, i) => ev.push({ k: 'step', key: `${id}#${i}`, assisted: false }));
        ev.push({ k: 'quiz', key: `${id}#${l.steps.length - 1}` }, { k: 'lesson', key: id });
      }
      ev.push({ k: 'step', key: 'l3#0', assisted: false }, { k: 'step', key: 'l3#1', assisted: false });
      await progressStore.recordEvents(ev);
      const prefs = JSON.parse(localStorage.getItem('ustaad-prefs-v1') || '{}');
      localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ ...prefs, lastLesson: { id: 'l3', step: 2 } }));
    }
    await progressStore.flush();
  }, [kind, lang]);
}

async function shoot(tag, vp, theme, lang, kind, extra) {
  const ctx = await browser.newContext({ viewport: vp });
  await ctx.addInitScript(([t, l]) => {
    localStorage.setItem('velxio-theme', t);
    const prefs = JSON.parse(localStorage.getItem('ustaad-prefs-v1') || '{}');
    localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ ...prefs, lang: l }));
  }, [theme, lang]);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${tag}: ${e}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${tag}: ${m.text()}`); });
  await seed(page, kind, lang);
  if (extra) await page.evaluate(extra);
  await page.goto(`${config.baseUrl}/`);
  await page.waitForSelector('.u-hero, [role=alert]');
  await page.waitForSelector('.u-stat__value');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  const ov = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  if (ov) problems.push(`overflow ${tag}`);
  await page.screenshot({ path: `${OUT}/dashboard-${tag}.png`, fullPage: false });
  if (vp.width < 500) await page.screenshot({ path: `${OUT}/dashboard-${tag}-full.png`, fullPage: true });
  await ctx.close();
}

for (const [vpName, vp] of VPS) {
  for (const theme of ['dark', 'light']) {
    for (const s of SCENARIOS) {
      await shoot(`${s.id}-${vpName}-${theme}-${s.lang}`, vp, theme, s.lang, s.seed);
    }
  }
}

// All lessons done (1366 dark), plus the 360px overflow check on the active state.
await shoot('done-1366x768-dark-en-IN', { width: 1366, height: 768 }, 'dark', 'en-IN', 'active', async () => {
  const { progressStore } = await import('/src/ustaad/services/progressStore.ts');
  const { LESSONS } = await import('/src/ustaad/lessons/index.ts');
  const ev = [];
  for (const l of LESSONS) {
    l.steps.forEach((_, i) => ev.push({ k: 'step', key: `${l.id}#${i}`, assisted: false }));
    ev.push({ k: 'lesson', key: l.id });
  }
  await progressStore.recordEvents(ev);
  await progressStore.flush();
});
await shoot('active-360x800-dark-en-IN', { width: 360, height: 800 }, 'dark', 'en-IN', 'active');

// Hover preloads the editor chunk.
{
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  await seed(page, 'new', 'en-IN');
  await page.goto(`${config.baseUrl}/`);
  await page.waitForSelector('.u-hero__go');
  const reqs = [];
  page.on('request', (r) => { if (/EditorPage/.test(r.url())) reqs.push(r.url()); });
  await page.hover('.u-hero__go');
  await page.waitForTimeout(800);
  if (!reqs.length) problems.push('hover did not request the EditorPage chunk');
  await ctx.close();
}

await browser.close();
console.log('page/console errors:', errors.length ? errors.join('\n') : 'none');
console.log('problems:', problems.length ? problems.join('\n') : 'none');
process.exit(errors.length || problems.length ? 1 : 0);
