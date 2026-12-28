// Task 13.10: Achievements page at /achievements.
//  - empty and populated (real events recorded through progressStore in a test profile)
//  - 1366x768 and 390x844, dark and light, English, Tamil and Hindi
//  - no horizontal overflow, touch targets >= 44px on mobile, zero page errors
//  - screenshots: review/final/achievements-*.png
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

// Vite serves modules with an HMR `?t=` suffix; import the exact URL the app loaded.
const appUrl = (page, file) =>
  page.evaluate(
    (f) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/ustaad/services/' + f)) ?? '/src/ustaad/services/' + f,
    file,
  );

const LANGS = { en: 'en-IN', ta: 'ta-IN', hi: 'hi-IN' };

export default async function run({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'review', 'final');
  fs.mkdirSync(out, { recursive: true });
  const errors = [];
  const check = (ok, msg) => {
    if (!ok) throw new Error('achievements: ' + msg);
  };

  const combos = [
    { vp: { width: 1366, height: 768 }, theme: 'dark', lang: 'en' },
    { vp: { width: 1366, height: 768 }, theme: 'light', lang: 'en' },
    { vp: { width: 1366, height: 768 }, theme: 'dark', lang: 'ta' },
    { vp: { width: 1366, height: 768 }, theme: 'dark', lang: 'hi' },
    { vp: { width: 390, height: 844 }, theme: 'dark', lang: 'en' },
    { vp: { width: 390, height: 844 }, theme: 'light', lang: 'ta' },
    { vp: { width: 390, height: 844 }, theme: 'dark', lang: 'hi' },
  ];

  for (const { vp, theme, lang } of combos) {
    const tag = `[${vp.width} ${theme} ${lang}]`;
    const ctx = await browser.newContext({ viewport: vp });
    await ctx.addInitScript(([t, l]) => {
      localStorage.setItem('velxio-theme', t);
      localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: l }));
    }, [theme, LANGS[lang]]);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`${tag}: ${e}`));

    // Empty state
    await page.goto(`${config.baseUrl}/achievements`);
    await page.waitForSelector('.u-ach [data-achievement]', { timeout: 20000 });
    await page.waitForTimeout(500);
    check((await page.locator('[data-achievement][data-earned="true"]').count()) === 0, `${tag} empty: no earned badge`);
    check((await page.locator('a[href="/learn/l1"]').count()) >= 1, `${tag} empty: link to Topic 1`);
    if (lang === 'en' && theme === 'dark') {
      await page.screenshot({ path: path.join(out, `achievements-empty-${vp.width}-${theme}-${lang}.png`), fullPage: true });
    }

    // Populated: real events through the progress store (test profile).
    const url = await appUrl(page, 'progressStore.ts');
    await page.evaluate(async (u) => {
      const { progressStore } = await import(u);
      await progressStore.init();
      const ev = [];
      for (let n = 1; n <= 12; n++) {
        for (let s = 0; s < 3; s++) ev.push({ k: 'step', key: `l${n}#${s}`, assisted: s === 2 && n % 4 === 0 });
        ev.push({ k: 'quiz', key: `l${n}#3` });
        ev.push({ k: 'lesson', key: `l${n}` });
      }
      await progressStore.recordEvents(ev);
      await progressStore.flush();
    }, url);
    await page.waitForTimeout(500);
    const earned = await page.locator('[data-achievement][data-earned="true"]').count();
    check(earned >= 2, `${tag} populated: earned badges (${earned})`);
    check((await page.locator('[data-testid="ach-history"] li').count()) > 0, `${tag} populated: history rows`);
    check((await page.locator('button:has-text("+")').count()) >= 0, 'noop');

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    check(!overflow, `${tag} horizontal overflow`);

    if (vp.width < 768) {
      const small = await page.evaluate(() =>
        [...document.querySelectorAll('.u-ach button, .u-ach a')]
          .map((el) => ({ r: el.getBoundingClientRect(), t: el.textContent.trim().slice(0, 20) }))
          .filter((x) => x.r.width > 0 && (x.r.height < 44 || x.r.width < 44))
          .map((x) => `${x.t}:${Math.round(x.r.width)}x${Math.round(x.r.height)}`),
      );
      check(small.length === 0, `${tag} touch targets < 44px: ${small.join(', ')}`);
    }

    await page.screenshot({ path: path.join(out, `achievements-${vp.width}-${theme}-${lang}.png`), fullPage: true });

    // Goal editor persists across reload.
    if (lang === 'en' && theme === 'dark') {
      await page.locator('[role="radio"]', { hasText: /^6$/ }).click();
      await page.waitForTimeout(400);
      await page.reload();
      await page.waitForSelector('.u-ach [data-achievement]');
      await page.waitForTimeout(500);
      const checked = await page.locator('[role="radio"][aria-checked="true"]').first().innerText();
      check(checked.trim() === '6', `${tag} weekly goal persisted (${checked})`);
    }
    await ctx.close();
  }

  await browser.close();
  check(errors.length === 0, 'page errors: ' + errors.join(' | '));
}
