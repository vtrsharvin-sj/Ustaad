// Task 19.7: mobile checks at 360x800, 390x844 (and 768x1024), dark+light, en/hi/ta.
// Pages: /, /learn, /about, /onboarding. Checks: horizontal overflow, sticky CTA overlap,
// heading/control collisions, 44px touch targets, page errors. Screenshots go to review/refinement.
import fs from 'node:fs';
import { chromium } from 'playwright';
import config from './playwright.config.mjs';

const OUT = 'e2e-ustaad/review/refinement';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch(config.launchOptions);
const errors = [];
const problems = [];
const exceptions = new Map(); // touch-target exceptions: key -> count
const NAMES = { 'en-IN': 'Priya', 'ta-IN': '\u0b85\u0ba9\u0bcd\u0baa\u0bc1', 'hi-IN': '\u092a\u094d\u0930\u093f\u092f\u093e' };
const VPS = [
  { name: '360x800', width: 360, height: 800 },
  { name: '390x844', width: 390, height: 844 },
  { name: '768x1024', width: 768, height: 1024 },
];
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null; // e.g. ONLY=360x800
const LANGS = process.env.LANGS ? process.env.LANGS.split(',') : ['en-IN', 'hi-IN', 'ta-IN'];
const THEMES = process.env.THEMES ? process.env.THEMES.split(',') : ['dark', 'light'];

async function seed(page, lang) {
  await page.goto(`${config.baseUrl}/about`);
  await page.waitForSelector('.u-about');
  await page.evaluate(async (name) => {
    const { progressStore } = await import('/src/ustaad/services/progressStore.ts');
    const { LESSONS } = await import('/src/ustaad/lessons/index.ts');
    await progressStore.init();
    await progressStore.setOnboarded({});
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
    await progressStore.flush();
  }, NAMES[lang]);
}

/** Runs inside the page. Returns findings for the current scroll state. */
const PAGE_HELPERS = () => {
  const vis = (e) => {
    const cs = getComputedStyle(e);
    if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) return false;
    const r = e.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  };
  const inSticky = (e) => !!e.closest('.u-sticky-cta');
  const interactiveSel = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=menuitem], [role=radio], [role=checkbox], [role=switch], [tabindex]:not([tabindex="-1"])';
  const hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
  /** Rect of the text actually drawn inside e (not the box). */
  const textRect = (e) => {
    const rg = document.createRange();
    rg.selectNodeContents(e);
    return rg.getBoundingClientRect();
  };
  const describe = (e) => `${e.tagName.toLowerCase()}${e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : ''}:"${(e.textContent || e.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 28)}"`;
  window.__h = { vis, inSticky, interactiveSel, hit, textRect, describe };
};

async function auditPage(page, tag, route, vp) {
  await page.evaluate(PAGE_HELPERS);
  const found = [];
  // 1. horizontal overflow
  const ov = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, wide: [...document.querySelectorAll('body *')].filter((e) => { const r = e.getBoundingClientRect(); return r.right > document.documentElement.clientWidth + 1 && r.width > 0 && !e.closest('[data-scroll], .u-roadmap__scroll, .u-sr-only') && getComputedStyle(e).position !== 'fixed'; }).slice(0, 4).map((e) => e.tagName + '.' + e.className) }));
  if (ov.sw > ov.cw) found.push(`overflow ${ov.sw}>${ov.cw} ${ov.wide.join(' ')}`);

  // 2. clipped text (content wider than its overflow-hidden box)
  const clipped = await page.evaluate(() =>
    [...document.querySelectorAll('button, a, h1, h2, h3, .uc-badge, label')]
      .filter((e) => window.__h.vis(e) && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible' && !e.closest('[data-scroll], .u-roadmap__scroll'))
      .map((e) => window.__h.describe(e)));
  if (clipped.length) found.push(`clipped ${clipped.join(' | ')}`);

  // 3. heading vs control collisions (any heading text against any control that is not its ancestor/descendant)
  const coll = await page.evaluate(() => {
    const H = window.__h;
    const out = [];
    const heads = [...document.querySelectorAll('h1, h2, h3')].filter(H.vis);
    const ctrls = [...document.querySelectorAll(H.interactiveSel)].filter((c) => H.vis(c) && !H.inSticky(c));
    for (const h of heads) {
      const hr = H.textRect(h);
      for (const c of ctrls) {
        if (c.contains(h) || h.contains(c)) continue;
        if (H.hit(hr, c.getBoundingClientRect())) out.push(`${H.describe(h)} x ${H.describe(c)}`);
      }
    }
    // siblings inside section header rows
    for (const row of document.querySelectorAll('.u-sec__head, .u-recent__head, .u-cm__head, .u-lp__head, .u-rm__head')) {
      const kids = [...row.children].filter(H.vis).map((k) => [k, k.getBoundingClientRect()]);
      for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) if (H.hit(kids[i][1], kids[j][1])) out.push(`row ${H.describe(kids[i][0])} x ${H.describe(kids[j][0])}`);
    }
    return out;
  });
  if (coll.length) found.push(`collision ${coll.slice(0, 5).join(' | ')}`);

  // 4. touch targets
  const small = await page.evaluate(() => {
    const H = window.__h;
    const out = [];
    for (const e of document.querySelectorAll(H.interactiveSel)) {
      if (!H.vis(e) || e.closest('.u-skip')) continue;
      if (e.matches('input[type=radio], input[type=checkbox]') && e.closest('label')) continue; // the label is the target
      const r = e.getBoundingClientRect();
      if (r.width >= 43.5 && r.height >= 43.5) continue;
      const inline = e.tagName === 'A' && getComputedStyle(e).display === 'inline' && e.parentElement && /^(P|LI|SPAN|DD|DIV)$/.test(e.parentElement.tagName) && (e.parentElement.textContent || '').trim().length > (e.textContent || '').trim().length + 8;
      out.push({ d: H.describe(e), w: Math.round(r.width), h: Math.round(r.height), inline });
    }
    return out;
  });
  for (const s of small) {
    if (s.inline) {
      const k = `inline text link (exempt, WCAG 2.5.8 inline): ${s.d}`;
      exceptions.set(k, (exceptions.get(k) || 0) + 1);
    } else if (vp.width < 768) found.push(`target ${s.w}x${s.h} ${s.d}`);
    else { const k = `>=768 small target ${s.w}x${s.h}: ${s.d}`; exceptions.set(k, (exceptions.get(k) || 0) + 1); }
  }

  // 5. sticky CTA (phones, dashboard only)
  const hasSticky = await page.evaluate(() => !!document.querySelector('.u-sticky-cta'));
  if (hasSticky && vp.width < 768) {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(350);
    const atTop = await page.evaluate(() => { const s = document.querySelector('.u-sticky-cta'); return window.__h.vis(s); });
    if (atTop) found.push('sticky CTA visible while the hero Continue button is in view');
    // bottom: nothing visible may sit under the bar
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(500);
    const bottom = await page.evaluate(() => {
      const H = window.__h; const s = document.querySelector('.u-sticky-cta');
      if (!H.vis(s)) return { shown: false, hits: [] };
      const sr = s.getBoundingClientRect(); const hits = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const n = walker.currentNode; const el = n.parentElement;
        if (!n.textContent.trim() || !el || s.contains(el) || !H.vis(el)) continue;
        const rg = document.createRange(); rg.selectNodeContents(n);
        if (H.hit(rg.getBoundingClientRect(), sr)) hits.push('text ' + H.describe(el));
      }
      for (const c of document.querySelectorAll(H.interactiveSel)) if (!s.contains(c) && H.vis(c) && H.hit(c.getBoundingClientRect(), sr)) hits.push('control ' + H.describe(c));
      return { shown: true, hits, gap: Math.round(sr.top - Math.max(...[...document.querySelectorAll('.u-main *')].filter((e) => H.vis(e) && !s.contains(e)).map((e) => e.getBoundingClientRect().bottom).filter((b) => b <= innerHeight + 1))) };
    });
    if (!bottom.shown) found.push('sticky CTA not shown at bottom of page');
    if (bottom.hits.length) found.push(`sticky CTA covers content at bottom: ${bottom.hits.slice(0, 4).join(' | ')}`);
    // at other positions: every control, centred in the viewport, must be reachable (not covered by the bar)
    const covered = await page.evaluate(async () => {
      const H = window.__h; const s = document.querySelector('.u-sticky-cta'); const out = [];
      for (const c of document.querySelectorAll(H.interactiveSel)) {
        if (!H.vis(c) || s.contains(c) || c.closest('.u-top, .u-side')) continue;
        c.scrollIntoView({ block: 'center' });
        await new Promise((r) => requestAnimationFrame(() => r()));
        const r = c.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, Math.min(r.top + r.height / 2, innerHeight - 1));
        if (top && !c.contains(top) && !top.contains(c) && s.contains(top)) out.push(H.describe(c));
      }
      return out;
    });
    if (covered.length) found.push(`controls covered by sticky CTA when centred: ${covered.slice(0, 4).join(' | ')}`);
  }
  for (const f of found) problems.push(`${tag}: ${f}`);
  return found.length;
}

async function run(vp, theme, lang) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.width < 768, isMobile: false });
  await ctx.addInitScript(([t, l]) => {
    localStorage.setItem('velxio-theme', t);
    const prefs = JSON.parse(localStorage.getItem('ustaad-prefs-v1') || '{}');
    localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ ...prefs, lang: l }));
  }, [theme, lang]);
  const page = await ctx.newPage();
  let cur = '';
  page.on('pageerror', (e) => errors.push(`${cur}: ${e}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${cur}: ${m.text()}`); });
  await seed(page, lang);
  const pages = [['/', '.u-cm__row', 'home'], ['/learn', '.u-mc, .u-lp__head, .u-rm__level, h1', 'learn'], ['/about', '.u-about', 'about']];
  for (const [route, ready, name] of pages) {
    const tag = `${name}-${vp.name}-${theme}-${lang.slice(0, 2)}`;
    cur = tag;
    await page.goto(`${config.baseUrl}${route}`);
    await page.waitForSelector(ready);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/mobile-${tag}.png` });
    await auditPage(page, tag, route, vp);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(450);
    await page.screenshot({ path: `${OUT}/mobile-${tag}-bottom.png` });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `${OUT}/mobile-${tag}-full.png`, fullPage: true });
  }
  await ctx.close();

  // Onboarding: fresh profile (no onboardedAt)
  const ctx2 = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.width < 768 });
  await ctx2.addInitScript(([t, l]) => {
    localStorage.setItem('velxio-theme', t);
    localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: l }));
  }, [theme, lang]);
  const p2 = await ctx2.newPage();
  const tag = `onboarding-${vp.name}-${theme}-${lang.slice(0, 2)}`;
  p2.on('pageerror', (e) => errors.push(`${tag}: ${e}`));
  p2.on('console', (m) => { if (m.type() === 'error') errors.push(`${tag}: ${m.text()}`); });
  await p2.goto(`${config.baseUrl}/onboarding`);
  await p2.waitForSelector('.u-onb');
  await p2.evaluate(() => document.fonts.ready);
  await p2.waitForTimeout(500);
  await p2.screenshot({ path: `${OUT}/mobile-${tag}.png` });
  await auditPage(p2, tag, '/onboarding', vp);
  // second step too
  const next = p2.locator('.u-onb__nav .uc-btn--primary').first();
  if (await next.count()) { await next.click().catch(() => {}); await p2.waitForTimeout(500); await p2.screenshot({ path: `${OUT}/mobile-${tag}-step2.png` }); await auditPage(p2, tag + '-step2', '/onboarding', vp); }
  await ctx2.close();
}

const t0 = Date.now();
for (const vp of VPS) {
  if (ONLY && !ONLY.includes(vp.name)) continue;
  for (const theme of THEMES) for (const lang of LANGS) await run(vp, theme, lang);
}
await browser.close();
console.log(`done in ${Math.round((Date.now() - t0) / 1000)}s`);
console.log('exceptions:'); for (const [k, v] of exceptions) console.log(`  ${v}x ${k}`);
console.log(errors.length ? ['page errors:', ...errors] : 'no page/console errors');
console.log(problems.length ? ['problems:', ...problems] : 'no problems');
process.exitCode = problems.length || errors.length ? 1 : 0;
