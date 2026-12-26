// Checkpoint 8: screenshot matrix for the learning workspace + header overlap/overflow checks.
// usage: node e2e-ustaad/review-phase3.mjs [quick]
import fs from 'node:fs';
import { chromium } from 'playwright';
import config from './playwright.config.mjs';
const OUT = 'e2e-ustaad/review/phase3/final';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch(config.launchOptions);
const errors = [];
const problems = [];
const VP = Object.fromEntries(config.viewports.map((v) => [v.name, { width: v.width, height: v.height }]));
const TOPICS = ['l1', 'l2', 'l4', 'l21', 'l44', 'l41', 'l10'];

async function shoot({ topic, vpName, theme, lang, mode, step }) {
  const tag = `${topic}${step != null ? 's' + step : ''}-${mode}-${vpName}-${theme}-${lang.slice(0, 2)}`;
  const ctx = await browser.newContext({ viewport: VP[vpName] });
  await ctx.addInitScript(([t, l, m]) => {
    localStorage.setItem('velxio-theme', t);
    const prefs = JSON.parse(localStorage.getItem('ustaad-prefs-v1') || '{}');
    localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ ...prefs, lang: l, workspaceMode: m }));
    localStorage.setItem('ustaad-onboarded', '1');
  }, [theme, lang, mode]);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${tag}: ${e}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${tag}: ${m.text()}`); });
  await page.goto(`${config.baseUrl}/about`);
  await page.evaluate(async () => {
    const { progressStore } = await import('/src/ustaad/services/progressStore.ts');
    await progressStore.init();
    await progressStore.setOnboarded({});
    await progressStore.flush();
  });
  await page.goto(`${config.baseUrl}/learn/${topic}${step != null ? '?step=' + step : ''}`);
  await page.waitForSelector('[data-testid="workspace-topbar"]', { state: 'attached', timeout: 40000 });
  await page.waitForTimeout(2500);
  await page.evaluate(() => document.fonts.ready);
  const res = await page.evaluate(() => {
    const out = {};
    out.overflow = document.documentElement.scrollWidth > document.documentElement.clientWidth;
    const bar = document.querySelector('[data-testid="workspace-topbar"]');
    const kids = [...bar.querySelectorAll('.u-ws__row > *, .u-ws__meta > *')].filter((e) => e.offsetParent !== null && e.getBoundingClientRect().width > 0);
    const ov = [];
    for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) {
      const a = kids[i].getBoundingClientRect(), b = kids[j].getBoundingClientRect();
      const x = Math.min(a.right, b.right) - Math.max(a.left, b.left), y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (x > 1 && y > 1) ov.push(`${kids[i].className}|${kids[j].className}`);
    }
    out.overlap = ov;
    const t = bar.querySelector('.u-crumb__title');
    out.title = t ? { text: t.textContent, clipped: t.scrollWidth > t.clientWidth + 1, w: t.clientWidth } : null;
    out.barOverflow = bar.scrollWidth > bar.clientWidth + 1;
    return out;
  });
  if (res.overflow) problems.push(`page overflow ${tag}`);
  if (res.overlap.length) problems.push(`overlap ${tag}: ${res.overlap.join(', ')}`);
  if (res.title && res.title.w < 60) problems.push(`title tiny ${tag}: ${res.title.w}px`);
  if (res.barOverflow) problems.push(`bar overflow ${tag}`);
  if (res.title?.clipped) console.log(`  (truncated ${tag}: "${res.title.text}" ${res.title.w}px)`);
  await page.screenshot({ path: `${OUT}/${tag}.png` });
  await ctx.close();
}

const quick = process.argv[2] === 'quick';
// header robustness: all viewports, three languages, l41 (long title) + l2
for (const vpName of Object.keys(VP)) {
  for (const lang of quick ? ['en-IN'] : ['en-IN', 'ta-IN', 'hi-IN']) {
    for (const topic of ['l2', 'l41']) {
      await shoot({ topic, vpName, theme: 'dark', lang, mode: 'beginner' });
    }
  }
}
if (!quick) {
  for (const vpName of ['1920x1080', '1366x768', '1280x720', '768x1024', '390x844']) {
    for (const theme of ['dark', 'light']) {
      for (const mode of ['beginner', 'advanced']) {
        for (const topic of TOPICS) {
          if (!['1366x768', '390x844'].includes(vpName) && !['l1', 'l4', 'l41'].includes(topic)) continue;
          if (theme === 'light' && !['1366x768', '390x844'].includes(vpName)) continue;
          await shoot({ topic, vpName, theme, lang: 'en-IN', mode });
        }
      }
    }
  }
}
await browser.close();
console.log('PROBLEMS:\n' + (problems.join('\n') || 'none'));
console.log('ERRORS:\n' + ([...new Set(errors)].slice(0, 30).join('\n') || 'none'));

