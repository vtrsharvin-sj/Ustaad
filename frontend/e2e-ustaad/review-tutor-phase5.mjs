// Checkpoint 12 visual review of the AI tutor. usage: node e2e-ustaad/review-tutor-phase5.mjs
// Matrix A (mocked AI success): 6 topic/steps x 7 viewports, en dark.
// Matrix B (mocked AI success): 6 topic/steps x {light-en, dark-ta, dark-hi, light-ta, light-hi} x 1366/390.
// Matrix C (REAL backend, no credits): unavailable state, l1/l2 x en/ta x dark/light x 1366/390.
// Extra: l15 in Hindi (fallback notice), suggestion card on l4 (mocked chat), mic states (fake device).
// Writes e2e-ustaad/review/final/tutor-review/*.png and results.json.
import fs from 'node:fs';
import { chromium } from 'playwright';
import config from './playwright.config.mjs';

const OUT = 'e2e-ustaad/review/final/tutor-review';
fs.mkdirSync(OUT, { recursive: true });
const CASES = [
  { key: 'explain-l1', id: 'l1', type: 'explain' },
  { key: 'quiz-l1', id: 'l1', type: 'quiz' },
  { key: 'wire-l2', id: 'l2', type: 'wire' },
  { key: 'code-l4', id: 'l4', type: 'code' },
  { key: 'theory-l41', id: 'l41', type: 'explain' },
  { key: 'assessment-l10', id: 'l10', type: null },
];
const VPS = [
  [1920, 1080], [1366, 768], [1280, 720], [1024, 768], [768, 1024], [390, 844], [360, 800],
];
const SUGGESTION = 'Try this change.\n\n```suggestion\nvoid setup() {\n  pinMode(13, OUTPUT);\n}\nvoid loop() {\n  digitalWrite(13, HIGH);\n}\n```';
const MOCK = (reply) => async (route) => {
  const url = route.request().url();
  if (url.includes('/health')) return route.fulfill({ json: { ai_available: true } });
  if (url.includes('/chat')) return route.fulfill({ json: { reply } });
  if (url.includes('/translate')) return route.fulfill({ status: 503, json: { error: 'provider_unavailable', code: 'unavailable', retryable: true } });
  return route.fulfill({ status: 503, json: {} });
};
const results = [];
const problems = [];
const pageErrors = [];

async function newCtx(browser, [w, h], theme, lang, route, extra = {}) {
  const mobile = w < 768;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile, ...extra });
  await ctx.addInitScript(([t, l]) => {
    localStorage.setItem('velxio-theme', t);
    localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: l, narration: { auto: false, speed: 1, provider: 'auto' } }));
    localStorage.setItem('ustaad-onboarded', '1');
  }, [theme, lang]);
  if (route) await ctx.route('**/api/ustaad/**', route);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  await page.goto(`${config.baseUrl}/about`);
  await page.evaluate(async () => {
    const { progressStore } = await import('/src/ustaad/services/progressStore.ts');
    await progressStore.init(); await progressStore.setOnboarded({}); await progressStore.flush();
  });
  return { ctx, page, mobile };
}

async function openTopic(page, mobile, c) {
  await page.goto(`${config.baseUrl}/learn/${c.id}`);
  await page.waitForSelector('[data-testid="workspace-topbar"]', { state: 'attached', timeout: 60000 });
  if (mobile || (await page.locator('[data-testid="mobile-tabs"]').isVisible().catch(() => false))) {
    await page.locator('[data-testid="mobile-tabs"] [data-tab="tutor"]').click().catch(() => {});
  }
  await page.waitForSelector('[data-testid="tutor-panel"] [data-testid="step-card"]', { timeout: 60000 });
  const stepType = () => page.locator('[data-testid="tutor-panel"]').getAttribute('data-step-type');
  const want = c.type ?? 'quiz';
  for (let i = 0; i < 9; i++) {
    if ((await stepType()) === want) break;
    await page.getByTestId('next-step').click().catch(() => {});
    await page.waitForTimeout(150);
  }
  await page.waitForTimeout(600);
}

async function measure(page) {
  return page.evaluate(() => {
    const panel = document.querySelector('[data-testid="tutor-panel"]');
    const r = (e) => e.getBoundingClientRect();
    const body = panel.querySelector('.u-tutor__body');
    const footer = panel.querySelector('.u-tutor__footer');
    const toasts = [...document.querySelectorAll('[data-testid="toast-host"] > *, .u-toast')].filter((e) => e.offsetParent !== null).map((e) => r(e));
    const comp = panel.querySelector('textarea');
    const overlap = (a, b) => a && b && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    return {
      type: panel.getAttribute('data-step-type'),
      bodyH: body ? Math.round(body.clientHeight) : -1,
      pageOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      panelOverflow: panel.scrollWidth > panel.clientWidth + 1,
      footerInView: footer ? r(footer).bottom <= window.innerHeight + 1 && r(footer).top >= 0 : null,
      toastOverComposer: toasts.some((t) => overlap(t, comp && r(comp))),
      chips: [...panel.querySelectorAll('[data-testid="quick-actions"] [data-action]')].map((b) => b.getAttribute('data-action')),
      hasAvatar: !!panel.querySelector('[data-testid="tutor-avatar"], .u-tutor__avatar, svg'),
      hasStatus: !!panel.querySelector('.u-tutor__status'),
      hasNarration: !!panel.querySelector('.ustaad-narration, [data-testid="narration"]'),
      hasMic: !!panel.querySelector('[data-testid="mic"]'),
      hasComposer: !!comp,
      hasUnavailable: !!panel.querySelector('[data-testid="ai-status-notice"]'),
    };
  });
}

async function runMatrix(browser, name, vps, themes, langs, route, cases = CASES) {
  for (const vp of vps) for (const theme of themes) for (const lang of langs) {
    const tag = `${name}-${vp[0]}x${vp[1]}-${theme}-${lang.slice(0, 2)}`;
    const { ctx, page, mobile } = await newCtx(browser, vp, theme, lang, route);
    for (const c of cases) {
      try {
        await openTopic(page, mobile, c);
        const m = await measure(page);
        const where = `${c.key} ${tag}`;
        const issues = [];
        if (c.type && m.type !== c.type) issues.push(`step type ${m.type}`);
        if (m.pageOverflow) issues.push('page overflow');
        if (m.panelOverflow) issues.push('panel overflow');
        if (m.footerInView === false) issues.push('footer out of view');
        if (m.toastOverComposer) issues.push('toast over composer');
        if (name === 'C' && !m.hasUnavailable) issues.push('real backend: no unavailable notice');
        if (!m.hasComposer) issues.push('no composer');
        if (!m.hasMic) issues.push('no mic');
        if (vp[0] === 390 && m.bodyH < 320 && !(m.hasUnavailable && name === 'C')) issues.push(`text area ${m.bodyH}px < 320`);
        if (vp[0] === 390 && m.bodyH < 320 && m.hasUnavailable) issues.push(`text area ${m.bodyH}px (unavailable banner)`);
        await page.screenshot({ path: `${OUT}/${c.key}-${tag}.png` });
        results.push({ where, ...m, issues });
        for (const i of issues) problems.push(`${where}: ${i}`);
      } catch (e) {
        problems.push(`${c.key} ${tag}: ${String(e).split('\n')[0]}`);
      }
    }
    await ctx.close();
  }
}

const browser = await chromium.launch({
  ...config.launchOptions,
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
});
try {
  const ok = MOCK('A resistor limits the current.\n\n- It protects the LED.\n- Use 220 ohm.');
  await runMatrix(browser, 'A', VPS, ['dark'], ['en-IN'], ok);
  await runMatrix(browser, 'B', [[1366, 768], [390, 844]], ['light', 'dark'], ['en-IN', 'ta-IN', 'hi-IN'], ok);
  // Real backend: one real call (answers 402, no credits) so /health reports insufficient_credits for the next 5 minutes.
  await fetch('http://127.0.0.1:8001/api/ustaad/tts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: 'hi', lang: 'en-IN' }) }).catch(() => {});
  await runMatrix(browser, 'C', [[1366, 768], [390, 844]], ['dark', 'light'], ['en-IN', 'ta-IN'], null, CASES.slice(0, 3));

  // Extras: translation fallback (l15 hi), suggestion card, mic states, hint, chat.
  for (const vp of [[1366, 768], [390, 844]]) {
    const t = `${vp[0]}`;
    let { ctx, page, mobile } = await newCtx(browser, vp, 'dark', 'hi-IN', MOCK('ok'));
    await openTopic(page, mobile, { id: 'l15', type: 'explain' });
    await page.waitForTimeout(1200);
    const fb = await page.locator('[data-testid="translation-fallback"]').count();
    results.push({ where: `l15-hi-${t}`, translationNotice: fb });
    if (!fb) problems.push(`l15 hi ${t}: no translation fallback notice`);
    await page.screenshot({ path: `${OUT}/translation-fallback-l15-hi-${t}.png` });
    await page.goto(`${config.baseUrl}/learn/l1`);
    await page.waitForSelector('[data-testid="workspace-topbar"]', { state: 'attached', timeout: 60000 });
    if (mobile) await page.locator('[data-testid="mobile-tabs"] [data-tab="tutor"]').click().catch(() => {});
    await page.waitForSelector('[data-testid="tutor-panel"] [data-testid="step-card"]', { timeout: 60000 });
    await page.waitForTimeout(1200);
    const bundled = await page.locator('[data-testid="tutor-panel"]').innerText();
    if (!/[\u0900-\u097F]/.test(bundled)) problems.push(`l1 hi ${t}: no Devanagari text (bundled translation)`);
    await page.screenshot({ path: `${OUT}/translation-bundled-l1-hi-${t}.png` });
    await ctx.close();

    ({ ctx, page, mobile } = await newCtx(browser, vp, 'dark', 'en-IN', MOCK(SUGGESTION)));
    await openTopic(page, mobile, { id: 'l4', type: 'code' });
    await page.locator('[data-action="explainCode"]').click().catch(() => {});
    await page.waitForSelector('[data-role="ai"]:not([data-pending])', { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(500);
    const sug = await page.locator('[data-testid="suggestion-card"], .u-tutor__suggestion').count();
    results.push({ where: `suggestion-${t}`, suggestion: sug });
    if (!sug) problems.push(`suggestion card missing ${t}`);
    await page.screenshot({ path: `${OUT}/suggestion-card-l4-${t}.png` });
    await ctx.close();

    ({ ctx, page, mobile } = await newCtx(browser, vp, 'dark', 'en-IN', async (r) => {
      const u = r.request().url();
      if (u.includes('/health')) return r.fulfill({ json: { ai_available: true } });
      if (u.includes('/stt')) { await new Promise((x) => setTimeout(x, 1500)); return r.fulfill({ json: { transcript: 'what is an led' } }); }
      return r.fulfill({ status: 503, json: {} });
    }));
    await openTopic(page, mobile, { id: 'l1', type: 'explain' });
    await page.waitForTimeout(2500);
    const mic = page.locator('[data-testid="mic"]');
    await mic.click();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${OUT}/mic-recording-${t}.png` });
    const stopBtn = page.locator('[data-testid="mic-stop"], [data-testid="mic"]');
    await stopBtn.first().click().catch(() => {});
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/mic-transcribing-${t}.png` });
    await page.waitForTimeout(2500);
    const val = await page.locator('[data-testid="tutor-panel"] textarea').inputValue().catch(() => '');
    results.push({ where: `mic-${t}`, transcript: val });
    if (!/led/i.test(val)) problems.push(`mic ${t}: transcript not in composer ("${val}")`);
    await page.screenshot({ path: `${OUT}/mic-transcript-${t}.png` });
    await ctx.close();
  }
} finally {
  await browser.close();
}
fs.writeFileSync(`${OUT}/results.json`, JSON.stringify({ results, problems, pageErrors }, null, 1));
console.log(`shots=${results.length} problems=${problems.length} pageErrors=${pageErrors.length}`);
for (const p of problems) console.log(' - ' + p);
for (const p of pageErrors.slice(0, 5)) console.log(' ! ' + p);



