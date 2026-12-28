// Task 17.2: responsive audit. Every Ustaad route and one topic step of each type (explain, wire, code, run,
// quiz) at 1920x1080, 1366x768, 1280x720, 768x1024, 390x844 and 360x800, in both themes.
// Asserts no horizontal overflow (scrollWidth <= clientWidth) and no visible element wider than the viewport,
// and captures a screenshot of each. Screenshots: review/final/responsive/<viewport>-<theme>-<page>.png
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PAGES, seed, settle } from './a11y.spec.mjs';

// One topic step of each type (Topic 4: explain 0, wire 1, code 2, run 3, quiz 4).
const STEPS = [
  ['step-explain', '/learn/l4?step=0'],
  ['step-wire', '/learn/l4?step=1'],
  ['step-code', '/learn/l4?step=2'],
  ['step-run', '/learn/l4?step=3'],
  ['step-quiz', '/learn/l4?step=4'],
];

export default async function responsive({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'review', 'final', 'responsive');
  fs.mkdirSync(out, { recursive: true });
  const errors = [];
  const failures = [];
  const only = process.env.USTAAD_THEMES?.split(',') ?? ['dark', 'light'];
  try {
    for (const theme of only) {
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
      await ctx.addInitScript(([th]) => {
        localStorage.setItem('velxio-theme', th);
        if (!localStorage.getItem('ustaad-prefs-v1')) localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: 'en-IN' }));
      }, [theme]);
      const page = await ctx.newPage();
      page.on('pageerror', (e) => errors.push(`[${theme}] ${e}`));
      await page.route('**/api/ustaad/tts', (r) => r.fulfill({ status: 503, body: '' }));
      await seed(page, config.baseUrl);
      for (const vp of config.viewports) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        for (const [name, url] of [...PAGES.filter(([n]) => n !== 'topic-l4'), ...STEPS]) {
          await page.goto(config.baseUrl + url);
          await settle(page, url);
          if (vp.width < 768 && url.startsWith('/learn/')) {
            await page.locator('[data-testid="mobile-tabs"] [data-tab="tutor"]').click().catch(() => {});
            await page.waitForTimeout(300);
          }
          const r = await page.evaluate(() => {
            const de = document.documentElement;
            const vw = de.clientWidth;
            const wide = [];
            for (const el of document.querySelectorAll('body *')) {
              const b = el.getBoundingClientRect();
              if (!b.width || !b.height) continue;
              const cs = getComputedStyle(el);
              if (cs.visibility === 'hidden' || cs.position === 'fixed' && b.right <= 0) continue;
              // Inside a scroll container (canvas, code editor, tables), wide content is intended.
              let p = el.parentElement;
              let scrolled = false;
              while (p && p !== document.body) {
                const ps = getComputedStyle(p);
                if (/(auto|scroll|hidden|clip)/.test(ps.overflowX)) { scrolled = true; break; }
                p = p.parentElement;
              }
              if (!scrolled && b.right > vw + 1) wide.push(`${el.tagName.toLowerCase()}.${[...el.classList].slice(0, 2).join('.')}(${Math.round(b.right - vw)}px)`);
            }
            return { overflow: de.scrollWidth - de.clientWidth, wide: wide.slice(0, 5) };
          });
          const ok = r.overflow <= 0 && r.wide.length === 0;
          console.log(`${ok ? 'ok  ' : 'FAIL'} responsive: [${vp.name} ${theme}] ${name} overflow=${r.overflow}${r.wide.length ? ' wide=' + r.wide.join(',') : ''}`);
          if (!ok) failures.push(`${vp.name} ${theme} ${name}`);
          await page.screenshot({ path: path.join(out, `${vp.name}-${theme}-${name}.png`) });
        }
      }
      await ctx.close();
    }
    if (errors.length) failures.push(`page errors: ${errors.join(' | ')}`);
    if (failures.length) throw new Error(`responsive: ${failures.length} failure(s): ${failures.join('; ')}`);
    console.log('ok   responsive: no page errors');
  } finally {
    await browser.close();
  }
}
