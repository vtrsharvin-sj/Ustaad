// Task 21.5: screenshot matrix + structural checks for the Phase 3 refinements.
// usage: node e2e-ustaad/review-refine21.mjs
import fs from 'node:fs';
import { chromium } from 'playwright';
import config from './playwright.config.mjs';
const OUT = 'e2e-ustaad/review/refine21';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch(config.launchOptions);
const errors = [];
const problems = [];
const VPS = [{ n: '1366', width: 1366, height: 768 }, { n: '390', width: 390, height: 844 }];
const hit = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
for (const vp of VPS) for (const theme of ['dark', 'light']) for (const lang of ['en-IN', 'ta-IN']) {
  const tag = `${vp.n}-${theme}-${lang.slice(0, 2)}`;
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
  await ctx.addInitScript(([t, l]) => {
    localStorage.setItem('velxio-theme', t);
    const p = JSON.parse(localStorage.getItem('ustaad-prefs-v1') || '{}');
    localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ ...p, lang: l }));
    localStorage.setItem('ustaad-onboarded', '1');
  }, [theme, lang]);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${tag}: ${e}`));
  await page.goto(`${config.baseUrl}/about`);
  await page.evaluate(async () => {
    const { progressStore } = await import('/src/ustaad/services/progressStore.ts');
    await progressStore.init();
    await progressStore.setOnboarded({});
    await progressStore.flush();
  });
  const xpOf = () => page.evaluate(() => new Promise((res) => {
    const o = indexedDB.open('ustaad');
    o.onsuccess = () => {
      const db = o.result;
      if (!db.objectStoreNames.contains('progress')) return res(0);
      const g = db.transaction('progress').objectStore('progress').get('me');
      g.onsuccess = () => res((g.result?.events ?? []).length);
      g.onerror = () => res(-1);
    };
    o.onerror = () => res(-1);
  }));
  for (const topic of ['l1', 'l41', 'l10']) {
    await page.goto(`${config.baseUrl}/learn/${topic}`);
    await page.waitForSelector('[data-testid="workspace-topbar"]', { state: 'attached', timeout: 40000 });
    await page.waitForTimeout(2500);
    const s = await page.evaluate(() => {
      const vis = (e) => e.offsetParent !== null && e.getBoundingClientRect().width > 0;
      return {
        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        lang: [...document.querySelectorAll('[aria-label]')].filter((e) => /^(Language|மொழி|भाषा)/.test(e.getAttribute('aria-label')) && vis(e)).length,
        langBtns: [...document.querySelectorAll('button[aria-haspopup]')].filter((e) => /^(Language|மொழி|भाषा)/.test(e.getAttribute('aria-label') || '') && vis(e)).length,
        progress: [...document.querySelectorAll('[role=progressbar], .ustaad-step-count')].filter(vis).length,
      };
    });
    if (s.overflow) problems.push(`overflow ${topic} ${tag}`);
    if (s.langBtns > 1) problems.push(`language controls ${s.langBtns} ${topic} ${tag}`);
    if (topic === 'l1' && (await xpOf()) !== 0) problems.push(`events recorded on open ${tag}`);
    await page.screenshot({ path: `${OUT}/${topic}-${tag}.png` });
    console.log(tag, topic, JSON.stringify(s));
  }
  // XP toast on l1 via "Got it"
  await page.goto(`${config.baseUrl}/learn/l1`);
  await page.waitForSelector('[data-testid="workspace-topbar"]', { state: 'attached', timeout: 40000 });
  await page.waitForTimeout(1500);
  if (vp.width < 768) await page.locator('[data-testid="mobile-tabs"] [data-tab="tutor"]').click().catch(() => {});
  await page.getByTestId('got-it').click({ timeout: 8000 }).catch((e) => problems.push(`no got-it ${tag}`));
  await page.waitForSelector('.uc-toast', { timeout: 5000 }).catch(() => problems.push(`no toast ${tag}`));
  const boxes = await page.evaluate(() => {
    const b = (sel) => [...document.querySelectorAll(sel)].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0).map((r) => ({ x: r.x, y: r.y, width: r.width, height: r.height }));
    return { t: b('.uc-toast'), o: ['.ustaad-input-area', '[data-testid="mobile-tabs"]', '[data-ustaad-target="run"]'].flatMap((s) => b(s).map((r) => ({ s, ...r }))) };
  });
  for (const t of boxes.t) for (const o of boxes.o) if (hit(t, o)) problems.push(`toast overlaps ${o.s} ${tag}`);
  await page.screenshot({ path: `${OUT}/toast-${tag}.png` });
  // dashboard
  await page.goto(`${config.baseUrl}/`);
  await page.waitForTimeout(2000);
  const ov = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  if (ov) problems.push(`overflow dashboard ${tag}`);
  await page.screenshot({ path: `${OUT}/dashboard-${tag}.png` });
  await ctx.close();
}
// Velxio standalone routes
const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
for (const r of ['/editor', '/examples', '/example/blink-led']) {
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto(config.baseUrl + r);
  await page.waitForTimeout(5000);
  const info = await page.evaluate(() => ({ title: document.title, len: document.body.innerText.length, ustaad: !!document.querySelector('.u-shell') }));
  console.log(r, JSON.stringify(info), 'errors:', errs.length);
  if (info.len < 50 || errs.length) problems.push(`velxio route ${r} ${JSON.stringify(info)} ${errs}`);
  await page.screenshot({ path: `${OUT}/velxio${r.replace(/\//g, '_')}.png` });
  await page.close();
}
await browser.close();
console.log('page errors:', errors);
console.log(problems.length ? 'PROBLEMS:\n' + problems.join('\n') : 'NO PROBLEMS');
