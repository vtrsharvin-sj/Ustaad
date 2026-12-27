// Task 11.12: context-aware tutor in a real browser. /api/ustaad/* is mocked (no Sarvam calls).
//  1. l4 with a compile error: the chat request carries the compile error, the sketch, the course and the step.
//  2. A reply with a suggestion block shows a preview card; Apply changes the editor; Ctrl+Z in the editor restores it.
//  3. Show me where highlights pins on l2 (no chat request); Check my circuit puts a verdict in the thread.
// Screenshots: e2e-ustaad/review/final/tutor-context-*.png
// usage: npm run e2e:ustaad -- tutor-context
import fs from 'node:fs';

const OUT = 'e2e-ustaad/review/final';
const SUGGESTION = 'Add a delay so the blink is visible.\n\n```suggestion\nvoid setup() {\n  pinMode(13, OUTPUT);\n}\n\nvoid loop() {\n  digitalWrite(13, HIGH);\n  delay(500);\n  digitalWrite(13, LOW);\n  delay(500);\n}\n```';

async function setup(browser, config, vp, requests, reply) {
  const ctx = await browser.newContext({ viewport: vp, hasTouch: vp.width < 600, isMobile: vp.width < 600 });
  await ctx.addInitScript(() => {
    localStorage.setItem('velxio-theme', 'dark');
    const p = JSON.parse(localStorage.getItem('ustaad-prefs-v1') || '{}');
    localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ ...p, lang: 'en-IN' }));
    localStorage.setItem('ustaad-onboarded', '1');
  });
  await ctx.route('**/api/ustaad/**', async (route) => {
    const url = route.request().url();
    if (url.includes('/api/ustaad/health')) return route.fulfill({ json: { ai_available: true } });
    if (url.includes('/api/ustaad/chat')) {
      requests.push(JSON.parse(route.request().postData() || '{}'));
      return route.fulfill({ json: { reply: reply() } });
    }
    return route.fulfill({ status: 503, json: { detail: 'stub' } });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${config.baseUrl}/about`);
  await page.evaluate(async () => {
    const { progressStore } = await import('/src/ustaad/services/progressStore.ts');
    await progressStore.init();
    await progressStore.setOnboarded({});
    await progressStore.flush();
  });
  return { ctx, page, errors };
}

async function openTopic(page, config, id, type, mobile) {
  await page.goto(`${config.baseUrl}/learn/${id}`);
  await page.waitForSelector('[data-testid="workspace-topbar"]', { state: 'attached', timeout: 60000 });
  if (mobile) await page.locator('[data-testid="mobile-tabs"] [data-tab="tutor"]').click().catch(() => {});
  await page.waitForSelector('[data-testid="tutor-panel"] [data-testid="step-card"]', { timeout: 60000 });
  for (let i = 0; i < 9; i++) {
    if ((await page.locator('[data-testid="tutor-panel"]').getAttribute('data-step-type')) === type) break;
    await page.getByTestId('next-step').click();
    await page.waitForTimeout(150);
  }
  await page.waitForTimeout(800);
}

const sketch = (page) =>
  page.evaluate(async () => {
    const { useEditorStore } = await import('/src/store/useEditorStore.ts');
    return useEditorStore.getState().files[0]?.content ?? '';
  });

export default async function ({ chromium, config }) {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch(config.launchOptions);
  const problems = [];
  try {
    // ── 1. Compile error context on l4 ───────────────────────────────────────────
    {
      const requests = [];
      const { ctx, page, errors } = await setup(browser, config, { width: 1366, height: 768 }, requests, () => 'The compiler expected a semicolon at the end of the statement.');
      await openTopic(page, config, 'l4', 'code', false);
      await page.evaluate(async () => {
        const { useCompileLogsStore } = await import('/src/store/useCompileLogsStore.ts');
        useCompileLogsStore.getState().appendLogs([{ timestamp: new Date(), type: 'error', message: "sketch.ino:6:3: error: expected ';' before '}' token" }]);
      });
      await page.locator('textarea.u-tutor__textarea').fill('Why does my sketch fail to compile?');
      await page.locator('button.u-tutor__send').click();
      await page.waitForSelector('[data-role="ai"]:not([data-pending])', { timeout: 10000 });
      if (requests.length !== 1) problems.push(`l4: expected 1 chat request, saw ${requests.length}`);
      const c = requests[0]?.context ?? {};
      if (!String(c.compile_error ?? '').includes("expected ';'")) problems.push(`l4: compile_error missing: ${c.compile_error}`);
      if (!String(c.sketch ?? '').includes('void setup')) problems.push(`l4: sketch missing: ${String(c.sketch).slice(0, 60)}`);
      if (c.course !== 'Electronics & Arduino') problems.push(`l4: course ${c.course}`);
      if (c.step_type !== 'code') problems.push(`l4: step_type ${c.step_type}`);
      if (!/^Topic 4:/.test(c.lesson_title ?? '')) problems.push(`l4: lesson_title ${c.lesson_title}`);
      if (!/^Module 1:/.test(c.module ?? '')) problems.push(`l4: module ${c.module}`);
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${OUT}/tutor-context-compile-error.png` });
      if (errors.length) problems.push(`l4 page errors: ${errors.join(' | ')}`);
      await ctx.close();
    }

    // ── 2. Suggestion card: preview, apply, Ctrl+Z ───────────────────────────────
    for (const vp of [{ width: 1366, height: 768, tag: '1366' }, { width: 390, height: 844, tag: '390' }]) {
      const mobile = vp.width < 600;
      const requests = [];
      const { ctx, page, errors } = await setup(browser, config, { width: vp.width, height: vp.height }, requests, () => SUGGESTION);
      await openTopic(page, config, 'l4', 'code', mobile);
      const before = await sketch(page);
      await page.locator('[data-action="explainCode"]').click();
      await page.waitForSelector('[data-testid="suggestion-card"]', { timeout: 10000 });
      if ((await sketch(page)) !== before) problems.push(`suggestion ${vp.tag}: editor changed before Apply`);
      await page.locator('[data-testid="suggestion-card"]').scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${OUT}/tutor-context-suggestion-${vp.tag}.png` });
      await page.locator('[data-testid="suggestion-apply"]').click();
      await page.waitForTimeout(400);
      // The editor still holds the starter code, so no confirmation is needed here.
      const confirm = await page.locator('[data-testid="suggestion-confirm"]').count();
      if (confirm) await page.locator('[data-testid="suggestion-confirm-yes"]').click();
      await page.waitForTimeout(400);
      const after = await sketch(page);
      if (!after.includes('delay(500)')) problems.push(`suggestion ${vp.tag}: Apply did not change the editor`);
      if (!mobile) {
        // Ctrl+Z in the Monaco editor restores the previous code.
        await page.locator('.monaco-editor').first().click({ position: { x: 200, y: 60 } });
        await page.keyboard.press('Control+z');
        await page.waitForTimeout(500);
        const undone = await sketch(page);
        if (undone !== before) problems.push(`suggestion ${vp.tag}: Ctrl+Z did not restore the code (${undone.slice(0, 60)})`);
        await page.screenshot({ path: `${OUT}/tutor-context-suggestion-undone-${vp.tag}.png` });
      } else {
        await page.locator('[data-testid="suggestion-undo"]').click();
        await page.waitForTimeout(300);
        if ((await sketch(page)) !== before) problems.push('suggestion 390: Undo button did not restore the code');
      }
      if (errors.length) problems.push(`suggestion ${vp.tag} page errors: ${errors.join(' | ')}`);
      await ctx.close();
    }

    // ── 3. Show me where and Check my circuit on l2 (no AI) ──────────────────────
    {
      const requests = [];
      const { ctx, page, errors } = await setup(browser, config, { width: 1366, height: 768 }, requests, () => 'unused');
      await openTopic(page, config, 'l2', 'wire', false);
      await page.locator('[data-action="showWhere"]').click();
      await page.waitForTimeout(500);
      const note = await page.locator('[data-role="system"]').last().textContent();
      if (!/Look at this connection/.test(note ?? '')) problems.push(`l2: show me where note: ${note}`);
      const highlighted = await page.evaluate(async () => {
        const { getHintHighlight } = await import('/src/ustaad/services/hintHighlight.ts');
        return getHintHighlight()?.target.kind ?? null;
      });
      if (highlighted !== 'pins') problems.push(`l2: highlight store target ${highlighted}`);
      await page.screenshot({ path: `${OUT}/tutor-context-show-where.png` });
      await page.getByTestId('check-circuit').click();
      await page.waitForTimeout(600);
      const verdict = await page.locator('[data-role="system"]').last().textContent();
      if (!/connections are correct|Circuit complete/.test(verdict ?? '')) problems.push(`l2: check verdict: ${verdict}`);
      if (requests.length) problems.push(`l2: ${requests.length} chat request(s) sent for deterministic actions`);
      await page.screenshot({ path: `${OUT}/tutor-context-check-circuit.png` });
      if (errors.length) problems.push(`l2 page errors: ${errors.join(' | ')}`);
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
  if (problems.length) throw new Error(`tutor-context:\n- ${problems.join('\n- ')}`);
}
