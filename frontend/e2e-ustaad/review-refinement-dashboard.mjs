// Task 19.5: dashboard refinement screenshots plus hero height, above-the-fold and html lang checks.
import fs from 'node:fs';
import { chromium } from 'playwright';
import config from './playwright.config.mjs';
const OUT = 'e2e-ustaad/review/refinement';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch(config.launchOptions);
const errors = [];
const problems = [];
const NAMES = { 'en-IN': 'Priya', 'ta-IN': '\u0b85\u0ba9\u0bcd\u0baa\u0bc1', 'hi-IN': '\u092a\u094d\u0930\u093f\u092f\u093e' };

async function seed(page, kind, lang) {
  await page.goto(`${config.baseUrl}/about`);
  await page.waitForSelector('.u-about');
  await page.evaluate(async ([kind, name]) => {
    const { progressStore } = await import('/src/ustaad/services/progressStore.ts');
    const { LESSONS } = await import('/src/ustaad/lessons/index.ts');
    await progressStore.init();
    await progressStore.setOnboarded({});
    if (kind === 'active') {
      await progressStore.updateProfile({ displayName: name });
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
  }, [kind, NAMES[lang]]);
}

async function shoot({ page: route, kind, vp, vpName, theme, lang, ready }) {
  const tag = `dashboard-${kind}-${vpName}-${theme}-${lang.slice(0, 2)}`;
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
  await page.goto(`${config.baseUrl}${route}`);
  await page.waitForSelector(ready);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(350);
  const ov = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  if (ov) problems.push(`overflow ${tag}`);
  // clipped text check: any element whose content is wider than its box with overflow hidden
  const clipped = await page.evaluate(() =>
    [...document.querySelectorAll('button, a, .uc-badge, .u-stat__label, h1, h2, h3')]
      .filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible' && getComputedStyle(e).overflowX !== 'visible' && !e.closest('.u-roadmap__scroll, [data-scroll]'))
      .map((e) => `${e.tagName}.${e.className}: ${e.textContent.trim().slice(0, 30)}`)
  );
  if (clipped.length) problems.push(`clipped ${tag}: ${clipped.join(' | ')}`);
  await page.screenshot({ path: `${OUT}/${tag}.png` });
  if (vp.width < 500) await page.screenshot({ path: `${OUT}/${tag}-full.png`, fullPage: true });
  await ctx.close();
}

const VP = Object.fromEntries(config.viewports.map((v) => [v.name, { width: v.width, height: v.height }]));
const READY = '.u-cm__row';
const measures = [];
for (const kind of ['active', 'new']) {
  for (const theme of ['dark', 'light']) {
    for (const vpName of ['1920x1080', '1366x768', '390x844', '360x800']) {
      for (const lang of ['en-IN', 'ta-IN', 'hi-IN']) {
        if (kind === 'new' && lang !== 'en-IN') continue;
        await shoot({ page: '/', kind, vp: VP[vpName], vpName, theme, lang, ready: READY });
      }
    }
  }
}
// Measurements at 1366x768, English, dark.
{
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await ctx.addInitScript(() => localStorage.setItem('velxio-theme', 'dark'));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`measure: ${e}`));
  await seed(page, 'active', 'en-IN');
  await page.goto(`${config.baseUrl}/`);
  await page.waitForSelector(READY);
  await page.waitForTimeout(400);
  const m = await page.evaluate(() => {
    const r = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
    return { hero: r('.u-hero'), cta: r('.u-hero__go'), firstRow: r('.u-cm__row'), grid: r('.u-cm__grid'), lang: document.documentElement.lang, vh: innerHeight };
  });
  console.log('1366x768', JSON.stringify(m));
  const before = 403;
  const red = Math.round((1 - m.hero.height / before) * 100);
  console.log(`hero ${m.hero.height}px vs ${before}px before: -${red}%`);
  if (red < 20 || red > 25) problems.push(`hero reduction ${red}% outside 20-25%`);
  if (!(m.cta.bottom <= m.vh)) problems.push('CTA below fold');
  if (!(m.firstRow.bottom <= m.vh)) problems.push('first topic row below fold');
  await ctx.close();
}
// <html lang> on / and /learn in ta and hi
for (const [lang, want] of [['ta-IN', 'ta'], ['hi-IN', 'hi'], ['en-IN', 'en']]) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await ctx.addInitScript((l) => {
    const prefs = JSON.parse(localStorage.getItem('ustaad-prefs-v1') || '{}');
    localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ ...prefs, lang: l }));
  }, lang);
  const page = await ctx.newPage();
  await seed(page, 'active', lang);
  for (const route of ['/', '/learn', '/about']) {
    await page.goto(`${config.baseUrl}${route}`);
    await page.waitForSelector('.u-shell, main, h1');
    await page.waitForTimeout(1500);
    const got = await page.evaluate(() => document.documentElement.lang);
    console.log(`html lang ${lang} ${route}: ${got}`);
    if (got !== want) problems.push(`html lang ${lang} ${route}: ${got}`);
  }
  await ctx.close();
}
await browser.close();
console.log(errors.length ? errors : 'no page/console errors');
console.log(problems.length ? problems : 'no problems');