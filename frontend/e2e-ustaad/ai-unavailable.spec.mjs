// Task 11.14: Ustaad is fully usable with the AI down.
// Every /api/ustaad/** request is blocked, in three ways: aborted (network error), 402 (out of credits) and 503.
// In each variant the learner:
//   - acknowledges topic 1's explain steps with "Got it"
//   - opens the l2 wire step, reads authored hints, builds the circuit and sees it complete
//   - answers topic 1's quiz (graded by keywords, with the "keyword check" note)
//   - switches to Tamil (English step text with the translation notice) and reloads
// and the page shows exactly one AI unavailable notice, no AI toasts, zero page errors, and nothing busy after 35 s.
// The browser is also taken offline: the offline banner shows, AI actions are disabled, "Got it" still works.
// Screenshots: review/final/ai-unavailable-<theme>-<lang>-<width>.png
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

const VARIANTS = {
  abort: (route) => route.abort('connectionrefused'),
  402: (route) => route.fulfill({ status: 402, contentType: 'application/json', body: JSON.stringify({ error: 'provider_unavailable', code: 'insufficient_credits', retryable: false }) }),
  503: (route) => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'provider_unavailable', code: 'upstream_error', retryable: true }) }),
};
const EXPECT_VARIANT = { abort: 'unreachable', 402: 'credits', 503: 'unreachable' };

export default async function run({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const out = path.join(here, 'review', 'final');
  fs.mkdirSync(out, { recursive: true });
  const errors = [];
  const check = (ok, msg) => {
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`);
    if (!ok) throw new Error('ai-unavailable: ' + msg);
  };

  async function newPage({ variant, theme = 'dark', lang = 'en-IN', width = 1366, height = 768 }) {
    const ctx = await browser.newContext({ viewport: { width, height } });
    await ctx.addInitScript(([t, l]) => {
      localStorage.setItem('velxio-theme', t);
      // Only on the first load: a later language switch must survive navigation.
      if (!sessionStorage.getItem('au-init')) { sessionStorage.setItem('au-init', '1'); localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: l })); }
    }, [theme, lang]);
    const page = await ctx.newPage();
    // Topics 11-20 now have hand-written Hindi and Tamil (task 22.2). Serve that bundle empty here, so these topics
    // still exercise the runtime translation service and its fallback, which is what this spec is about.
    await page.route(/\/src\/ustaad\/lessons\/i18n\/steps\.m2\.(hi|ta)\.json/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export default {};' }));
    const tag = `${variant}/${theme}/${lang}/${width}`;
    page.on('pageerror', (e) => {
      // Known Velxio issue, not Ustaad: the generated ngspice loader rejects when its .wasm fetch is cut off by a full
      // page navigation mid-load (this spec navigates a lot). Reported in docs/ustaad-final-report.md.
      if (/Failed to fetch/.test(String(e)) && /wasm\/ngspice-interactive\/ngspice-lib\.js/.test(String(e.stack))) return;
      errors.push(`[${tag}] ${String(e)} @ ${String(e.stack ?? '').split('\n').slice(1, 4).join(' <- ')}`);
    });
    const aiCalls = [];
    await page.route('**/api/ustaad/**', (route) => {
      aiCalls.push(new URL(route.request().url()).pathname);
      return VARIANTS[variant](route);
    });
    const appUrl = (file) =>
      page.evaluate((f) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes(f)) ?? '/src/' + f, file);
    await page.goto(config.baseUrl + '/about');
    await page.waitForSelector('h1');
    const progressUrl = await appUrl('ustaad/services/progressStore.ts');
    await page.evaluate(async (u) => (await import(u)).progressStore.setOnboarded({}), progressUrl);
    return { ctx, page, aiCalls, appUrl, tag };
  }

  const notices = (page) => page.getByTestId('ai-status-notice');
  const aiToasts = (page) =>
    page.evaluate(() => [...document.querySelectorAll('.uc-toast')].map((t) => t.textContent ?? '').filter((s) => /AI|voice|Voice|translat|Translat|குரல்|மொழிபெயர்/.test(s)));
  async function assertOneNotice(page, tag, variant) {
    await notices(page).first().waitFor({ timeout: 20000 });
    check((await notices(page).count()) === 1, `[${tag}] exactly one AI notice`);
    const v = await notices(page).first().getAttribute('data-variant');
    if (variant) check(v === variant, `[${tag}] notice variant is ${variant} (got ${v})`);
    const toasts = await aiToasts(page);
    check(toasts.length === 0, `[${tag}] no AI/voice/translation toast stacked on it (${JSON.stringify(toasts)})`);
  }

  try {
    // ── The full journey, once per blocking variant ──
    for (const variant of Object.keys(VARIANTS)) {
      const { ctx, page, aiCalls, appUrl, tag } = await newPage({ variant });
      // Topic 1: the explain steps complete with "Got it".
      await page.goto(config.baseUrl + '/learn/l1');
      await page.getByTestId('step-card').waitFor({ timeout: 60000 });
      check((await page.getByTestId('step-card').innerText()).trim().length > 40, `[${tag}] step text renders from lesson data`);
      await assertOneNotice(page, tag, EXPECT_VARIANT[variant]);
      for (let i = 0; i < 2; i++) {
        await page.getByTestId('got-it').click();
        await page.getByTestId('step-complete').waitFor({ timeout: 5000 });
        await page.getByTestId('next-step').click();
        await page.waitForTimeout(400);
      }
      check(true, `[${tag}] both explain steps acknowledged`);
      // AI actions are disabled with a reason; the composer refuses to send.
      const aiChip = page.locator('[data-testid="quick-actions"] [data-action]:not([data-action="checkCircuit"])').first();
      if (await aiChip.count()) check(await aiChip.isDisabled(), `[${tag}] AI quick action is disabled`);
      check(await page.getByRole('button', { name: 'Send message' }).isDisabled(), `[${tag}] Send is disabled`);

      // Topic 2, wire step: authored hints and the deterministic validator.
      await page.goto(config.baseUrl + '/learn/l2?step=1');
      await page.locator('[data-ustaad-target="undo"]').waitFor({ timeout: 60000 });
      await page.getByTestId('wiring-checklist').waitFor({ timeout: 20000 });
      const before = aiCalls.length;
      await page.getByTestId('hint-button').first().click();
      await page.getByTestId('hint-1').waitFor({ timeout: 5000 });
      check((await page.getByTestId('hint-1').innerText()).trim().length > 10, `[${tag}] authored hint 1 shows`);
      check(aiCalls.length === before, `[${tag}] the hint made no AI request`);
      const storeUrl = await appUrl('store/useSimulatorStore.ts');
      const addWire = (id, a, b) =>
        page.evaluate(
          async ([u, id, a, b]) =>
            (await import(u)).useSimulatorStore.getState().addWire({
              id,
              start: { componentId: a[0], pinName: a[1], x: 0, y: 0 },
              end: { componentId: b[0], pinName: b[1], x: 20, y: 20 },
              waypoints: [],
              color: 'green',
            }),
          [storeUrl, id, a, b],
        );
      await addWire('au-1', ['arduino-uno', '5V'], ['r1', '1']);
      await addWire('au-2', ['r1', '2'], ['led1', 'A']);
      await addWire('au-3', ['led1', 'C'], ['arduino-uno', 'GND.1']);
      await page.getByTestId('step-complete').waitFor({ timeout: 8000 });
      check(true, `[${tag}] the l2 circuit validates and the wire step completes`);
      await assertOneNotice(page, tag + ' l2');

      // Topic 1 quiz: an open answer graded by keywords, with the note.
      await page.goto(config.baseUrl + '/learn/l1?step=3');
      // Topic 1's quiz is now a deterministic multiple-choice question: graded with no AI at all.
      await page.getByTestId('choice-b').waitFor({ timeout: 60000 });
      await page.getByTestId('choice-b').click();
      await page.getByTestId('check-answer').click();
      await page.getByTestId('quiz-feedback').waitFor({ timeout: 5000 });
      check((await page.getByTestId('quiz-feedback').getAttribute('data-correct')) === 'true', `[${tag}] quiz graded without AI`);

      // Language switch: English step text with the translation notice, still one AI notice.
      await page.getByRole('button', { name: /^Language/ }).first().click();
      await page.getByRole('menuitemradio', { name: 'தமிழ்' }).click();
      // Topics 1-10 have bundled Tamil (task 11.16); Topic 15 has none, so it shows English with the notice.
      await page.goto(config.baseUrl + '/learn/l15');
      await page.getByTestId('translation-fallback').first().waitFor({ timeout: 40000 });
      check(true, `[${tag}] Tamil: English text with the translation notice`);
      await assertOneNotice(page, tag + ' ta');

      // Reload: same step, same single notice.
      await page.reload();
      await page.getByTestId('step-card').waitFor({ timeout: 60000 });
      await assertOneNotice(page, tag + ' reload');

      if (variant === '402') {
        // Nothing keeps spinning.
        await page.waitForTimeout(35000);
        const busy = await page.evaluate(() => document.querySelectorAll('[aria-busy="true"], [data-pending="true"], [data-testid="translation-loading"]').length);
        check(busy === 0, `[${tag}] no busy element after 35 s (${busy})`);
        // Offline: banner, offline notice, AI off, core still works.
        await ctx.setOffline(true);
        await page.evaluate(() => window.dispatchEvent(new Event('offline')));
        await page.locator('.u-banner').first().waitFor({ timeout: 5000 });
        await assertOneNotice(page, tag + ' offline', 'offline');
        check(await page.locator('.u-tutor__send').first().isDisabled(), `[${tag}] offline: Send is disabled`);
        await ctx.setOffline(false);
      }
      check(!aiCalls.some((p) => p.endsWith('/chat')), `[${tag}] no chat request was ever fired automatically (${[...new Set(aiCalls)].join(', ')})`);
      await ctx.close();
    }

    // Offline core-learning check on a loaded page (the dev server cannot serve modules while offline).
    {
      const { ctx, page, tag } = await newPage({ variant: '402' });
      await page.goto(config.baseUrl + '/learn/l1');
      await page.getByTestId('got-it').waitFor({ timeout: 60000 });
      await page.waitForTimeout(1500);
      await ctx.setOffline(true);
      await page.locator('.u-banner').first().waitFor({ timeout: 5000 });
      await assertOneNotice(page, tag + ' offline-core', 'offline');
      await page.getByTestId('got-it').click();
      await page.getByTestId('step-complete').waitFor({ timeout: 5000 });
      check(true, `[${tag}] offline: "Got it" completes the step`);
      await page.screenshot({ path: path.join(out, 'ai-unavailable-offline-dark-en-1366.png') });
      await ctx.setOffline(false);
      await ctx.close();
    }

    // ── Screenshots: dark/light × en/ta × 1366/390 ──
    for (const theme of ['dark', 'light']) {
      for (const lang of ['en-IN', 'ta-IN']) {
        for (const [width, height] of [[1366, 768], [390, 844]]) {
          const { ctx, page, tag } = await newPage({ variant: '402', theme, lang, width, height });
          await page.goto(config.baseUrl + '/learn/l1');
          if (width < 768) {
            await page.locator('[data-testid="mobile-tabs"] [data-tab="tutor"]').waitFor({ timeout: 60000 });
            await page.locator('[data-testid="mobile-tabs"] [data-tab="tutor"]').click();
          }
          await page.getByTestId('step-card').waitFor({ timeout: 60000 });
          await assertOneNotice(page, tag, 'credits');
          // Topic 1 has bundled Tamil (task 11.16): Tamil step text and no fallback notice.
          if (lang === 'ta-IN') check(/[\u0B80-\u0BFF]/.test(await page.getByTestId('step-card').innerText()), `[${tag}] bundled Tamil step text`);
          await page.waitForTimeout(600);
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
          check(!overflow, `[${tag}] no horizontal overflow`);
          await page.screenshot({ path: path.join(out, `ai-unavailable-${theme}-${lang.slice(0, 2)}-${width}.png`) });
          await ctx.close();
        }
      }
    }
    check(errors.length === 0, `zero page errors (${errors.length})${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''}`);
  } finally {
    await browser.close();
  }
}






