// Task 11.11: the tutor panel in a real browser.
// Topics: explain (l1), wire (l2), code (l4), quiz (l1), theory (l41), assessment (l10).
// Checks relevance of the quick actions, the pinned footer, overflow and touch-target size, then writes
// screenshots (dark/light x en/ta/hi x 1366x768 and 390x844) to e2e-ustaad/review/final/tutor/.
// usage: npm run e2e:ustaad -- tutor-panel     (set TUTOR_FAST=1 for one theme/language only)
import fs from 'node:fs';

const OUT = 'e2e-ustaad/review/final/tutor';
const CASES = [
  { key: 'explain-l1', id: 'l1', type: 'explain', quick: { has: ['explainSimply'], not: ['explainCode', 'checkCircuit', 'showWhere'] } },
  { key: 'wire-l2', id: 'l2', type: 'wire', quick: { has: ['showWhere'], not: ['explainCode'] }, primary: 'check-circuit' },
  { key: 'code-l4', id: 'l4', type: 'code', quick: { has: ['explainCode'], not: ['checkCircuit', 'showWhere'] } },
  { key: 'quiz-l1', id: 'l1', type: 'quiz', quick: { has: ['hint'], not: ['explainCode', 'checkCircuit'] }, primary: 'check-answer' },
  { key: 'theory-l41', id: 'l41', type: 'explain', quick: { has: ['explainSimply'], not: ['explainCode'] } },
  { key: 'assessment-l10', id: 'l10', type: null, quick: { has: [], not: ['hint', 'challenge'] } },
];
const VIEWPORTS = [
  { n: '1366', width: 1366, height: 768, mobile: false },
  { n: '390', width: 390, height: 844, mobile: true },
];
const AI_STUB = async (route) => {
  const url = route.request().url();
  if (url.includes('/api/ustaad/health')) return route.fulfill({ json: { ai_available: true } });
  if (url.includes('/api/ustaad/chat')) return route.fulfill({ json: { reply: 'A resistor limits the current, like a narrow pipe limits water.\n\nThat keeps the LED safe.' } });
  return route.fulfill({ status: 503, json: { detail: 'stub' } });
};

export default async function ({ chromium, config }) {
  fs.mkdirSync(OUT, { recursive: true });
  const fast = process.env.TUTOR_FAST === '1';
  const themes = fast ? ['dark'] : ['dark', 'light'];
  const langs = fast ? ['en-IN'] : ['en-IN', 'ta-IN', 'hi-IN'];
  const browser = await chromium.launch(config.launchOptions);
  const problems = [];
  const errors = [];
  try {
    for (const vp of VIEWPORTS) for (const theme of themes) for (const lang of langs) {
      const tag = `${vp.n}-${theme}-${lang.slice(0, 2)}`;
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.mobile, isMobile: vp.mobile });
      await ctx.addInitScript(([t, l]) => {
        localStorage.setItem('velxio-theme', t);
        const p = JSON.parse(localStorage.getItem('ustaad-prefs-v1') || '{}');
        localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ ...p, lang: l }));
        localStorage.setItem('ustaad-onboarded', '1');
      }, [theme, lang]);
      await ctx.route('**/api/ustaad/**', AI_STUB);
      const page = await ctx.newPage();
      page.on('pageerror', (e) => errors.push(`${tag}: ${e}`));
      await page.goto(`${config.baseUrl}/about`);
      await page.evaluate(async () => {
        const { progressStore } = await import('/src/ustaad/services/progressStore.ts');
        await progressStore.init();
        await progressStore.setOnboarded({});
        await progressStore.flush();
      });

      for (const c of CASES) {
        await page.goto(`${config.baseUrl}/learn/${c.id}`);
        await page.waitForSelector('[data-testid="workspace-topbar"]', { state: 'attached', timeout: 60000 });
        if (vp.mobile) await page.locator('[data-testid="mobile-tabs"] [data-tab="tutor"]').click().catch(() => {});
        await page.waitForSelector('[data-testid="tutor-panel"] [data-testid="step-card"]', { timeout: 60000 });
        // Walk to the wanted step type (previewing never completes anything).
        if (c.type) {
          for (let i = 0; i < 9; i++) {
            const t = await page.locator('[data-testid="tutor-panel"]').getAttribute('data-step-type');
            if (t === c.type) break;
            await page.getByTestId('next-step').click();
            await page.waitForTimeout(150);
          }
        } else {
          // assessment: go to its quiz step
          for (let i = 0; i < 9; i++) {
            if ((await page.locator('[data-testid="tutor-panel"]').getAttribute('data-step-type')) === 'quiz') break;
            await page.getByTestId('next-step').click().catch(() => {});
            await page.waitForTimeout(150);
          }
        }
        await page.waitForTimeout(700);
        const info = await page.evaluate(() => {
          const panel = document.querySelector('[data-testid="tutor-panel"]');
          const r = (e) => e.getBoundingClientRect();
          const vis = (e) => e.offsetParent !== null && r(e).width > 0;
          const footer = panel.querySelector('.u-tutor__footer');
          const small = [...panel.querySelectorAll('button, textarea, a, [role=button]')]
            .filter(vis)
            .filter((e) => !e.closest('.ustaad-narration__speeds'))
            .map((e) => ({ t: (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 28), h: Math.round(r(e).height), w: Math.round(r(e).width) }));
          return {
            type: panel.getAttribute('data-step-type'),
            chips: [...panel.querySelectorAll('[data-testid="quick-actions"] [data-action]')].map((b) => b.getAttribute('data-action')),
            testids: [...panel.querySelectorAll('[data-testid]')].map((e) => e.getAttribute('data-testid')),
            overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
            panelOverflowX: panel.scrollWidth > panel.clientWidth + 1,
            footerBottom: footer ? Math.round(r(footer).bottom) : -1,
            footerTop: footer ? Math.round(r(footer).top) : -1,
            innerH: window.innerHeight,
            panelBox: { x: Math.round(r(panel).x), w: Math.round(r(panel).width), h: Math.round(r(panel).height) },
            small,
            codeBlocks: panel.querySelectorAll('pre.u-tutor__code').length,
            lists: panel.querySelectorAll('.u-tutor__list').length,
          };
        });
        const where = `${c.key} ${tag}`;
        if (c.type && info.type !== c.type) problems.push(`${where}: step type ${info.type}`);
        for (const a of c.quick.has) if (!info.chips.includes(a)) problems.push(`${where}: missing chip ${a} (${info.chips})`);
        for (const a of c.quick.not) if (info.chips.includes(a)) problems.push(`${where}: unexpected chip ${a}`);
        if (c.primary && !info.testids.includes(c.primary)) problems.push(`${where}: missing main action ${c.primary}`);
        if (info.overflowX) problems.push(`${where}: page overflow`);
        if (info.panelOverflowX) problems.push(`${where}: panel overflows horizontally`);
        if (info.footerBottom > info.innerH + 1 || info.footerTop < 0) problems.push(`${where}: footer not in view (${info.footerTop}-${info.footerBottom} of ${info.innerH})`);
        if (vp.mobile) for (const s of info.small) if (s.h < 44 && !/^\d/.test(s.t)) problems.push(`${where}: touch target "${s.t}" is ${s.w}x${s.h}`);
        await page.screenshot({ path: `${OUT}/${c.key}-${tag}.png` });
      }

      // One conversation (stubbed reply) on the wire topic, to see messages in the thread.
      if (lang === 'en-IN') {
        await page.goto(`${config.baseUrl}/learn/l2`);
        await page.waitForSelector('[data-testid="workspace-topbar"]', { state: 'attached', timeout: 60000 });
        if (vp.mobile) await page.locator('[data-testid="mobile-tabs"] [data-tab="tutor"]').click().catch(() => {});
        await page.waitForSelector('[data-testid="tutor-panel"] [data-testid="step-card"]', { timeout: 60000 });
        await page.locator('[data-action="explainSimply"]').click();
        await page.waitForSelector('[data-role="ai"]:not([data-pending])', { timeout: 10000 });
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${OUT}/chat-l2-${tag}.png` });
      }
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
  if (errors.length) problems.push(`page errors: ${errors.slice(0, 5).join(' | ')}`);
  if (problems.length) throw new Error(`Tutor panel checks failed:\n${problems.join('\n')}`);
}
