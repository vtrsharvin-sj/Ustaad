// Checkpoint 6: final screenshot matrix for the dashboard, learning path and about page.
import fs from 'node:fs';
import { chromium } from 'playwright';
import config from './playwright.config.mjs';
const OUT = 'e2e-ustaad/review/phase2/final';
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
  const tag = `${route === '/' ? 'dashboard' : route.slice(1)}-${kind}-${vpName}-${theme}-${lang.slice(0, 2)}`;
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
const DASH = '.u-stat__value';
for (const kind of ['new', 'active']) {
  for (const theme of ['dark', 'light']) {
    for (const vpName of Object.keys(VP)) {
      await shoot({ page: '/', kind, vp: VP[vpName], vpName, theme, lang: 'en-IN', ready: DASH });
    }
    for (const lang of ['ta-IN', 'hi-IN']) {
      for (const vpName of ['1366x768', '390x844']) {
        await shoot({ page: '/', kind, vp: VP[vpName], vpName, theme, lang, ready: DASH });
      }
    }
  }
}
for (const route of ['/learn', '/about']) {
  const ready = route === '/learn' ? '.u-roadmap, .u-path, main h1' : '.u-about';
  for (const theme of ['dark', 'light']) {
    for (const vpName of ['1920x1080', '1366x768', '768x1024', '390x844', '360x800']) {
      await shoot({ page: route, kind: 'active', vp: VP[vpName], vpName, theme, lang: 'en-IN', ready });
    }
    for (const lang of ['ta-IN', 'hi-IN']) {
      for (const vpName of ['1366x768', '390x844']) {
        await shoot({ page: route, kind: 'active', vp: VP[vpName], vpName, theme, lang, ready });
      }
    }
  }
}
await browser.close();
console.log(errors.length ? errors : 'no page/console errors');
console.log(problems.length ? problems : 'no problems');
