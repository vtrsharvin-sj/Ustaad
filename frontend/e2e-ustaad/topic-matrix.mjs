// Task 17.10, browser half of the fifty-topic verification matrix. Run: node e2e-ustaad/topic-matrix.mjs [l1,l2...]
// For every topic, in a fresh learner profile with Teacher mode off (topics are opened by URL):
//   load       /learn/<id> opens the workspace with the topic's board, parts and starter code
//   compile    Run sends the sketch to the real /api/compile and the build succeeds
//   simulate   the simulator reports a running board after the build
//   resume     after moving to step 2 and reloading /learn/<id>, the same step opens
//   language   switching to Hindi and Tamil mid-topic shows the step in that script
// Results: review/final/topic-matrix-browser.json (merged into docs/ustaad-topic-matrix.md by
// e2e-ustaad/write-topic-matrix.mjs). Exit code 1 when any topic fails.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import config from './playwright.config.mjs';
import { seed } from './a11y.spec.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
/** Topics whose starter sketch is broken on purpose (the learner finds the bugs): the build must report errors. */
const EXPECT_COMPILE_ERROR = new Set(['l48']);
const ids = process.argv[2] ? process.argv[2].split(',') : Array.from({ length: 50 }, (_, i) => `l${i + 1}`);
const SCRIPT = { hi: /[\u0900-\u097F]/, ta: /[\u0B80-\u0BFF]/ };

const browser = await chromium.launch(config.launchOptions);
const results = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await ctx.addInitScript(() => {
    localStorage.setItem('velxio-theme', 'dark');
    if (!localStorage.getItem('ustaad-prefs-v1')) localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: 'en-IN', workspaceMode: 'beginner' }));
  });
  const page = await ctx.newPage();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 200)));
  await page.route('**/api/ustaad/tts', (r) => r.fulfill({ status: 503, body: '' }));
  await seed(page, config.baseUrl);
  const mod = (p) => page.evaluate((x) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes(x)) ?? x, p);
  const lessonsUrl = await mod('/src/ustaad/lessons/index.ts');

  for (const id of ids) {
    const r = { id, load: 'fail', compile: 'fail', simulate: 'fail', resume: 'fail', language: 'fail', notes: [] };
    const errBefore = pageErrors.length;
    try {
      const lesson = await page.evaluate(async ([u, i]) => {
        const l = (await import(u)).getLesson(i);
        return { board: l.board, parts: l.components.filter((c) => !/arduino|esp32|pico/.test(c.type)).length, code: l.code.split('\n').find((x) => x.trim().length > 0), steps: l.steps.length };
      }, [lessonsUrl, id]);
      await page.goto(`${config.baseUrl}/learn/${id}?step=0`);
      await page.waitForFunction(() => window.__velxioStores?.useSimulatorStore.getState().boards.length > 0, null, { timeout: 90000 });
      await page.waitForSelector('[data-testid="workspace-topbar"] [data-ustaad-target="run"]', { timeout: 60000 });
      // A transient board can mount before the lesson's optional libraries finish loading.
      // Wait for the requested sketch and parts, then verify the complete state below.
      await page.waitForFunction(({code, board, parts}) => {
        const sim = window.__velxioStores.useSimulatorStore.getState();
        const editor = window.__velxioStores.useEditorStore.getState();
        return sim.boards[0]?.boardKind === board && sim.components.length === parts &&
          editor.files.some(f => f.content.includes(code.trim()));
      }, lesson, {timeout:60000});
      await page.waitForTimeout(1500);
      const s = await page.evaluate(() => {
        const sim = window.__velxioStores.useSimulatorStore.getState();
        const ed = window.__velxioStores.useEditorStore.getState();
        return { kinds: sim.boards.map((b) => b.boardKind), parts: sim.components.length, code: ed.files.map((f) => f.content).join('\n') };
      });
      const loadOk = s.kinds.length === 1 && s.kinds[0] === lesson.board && s.parts === lesson.parts && s.code.includes(lesson.code.trim());
      r.load = loadOk ? 'pass' : 'fail';
      if (!loadOk) r.notes.push(`load: boards ${s.kinds} parts ${s.parts}/${lesson.parts}`);

      const compile = page.waitForResponse((x) => x.url().includes('/api/compile/start') && x.request().method() === 'POST', { timeout: 180000 });
      await page.locator('[data-testid="workspace-topbar"] [data-ustaad-target="run"]').click();
      const res = await compile;
      // The build is a job: the start call returns { job_id }; the result comes from polling the status call.
      const started = await res.json().catch(() => ({}));
      let body = {};
      const deadline = Date.now() + 240000;
      while (started.job_id && Date.now() < deadline) {
        const st = await page.evaluate(async (j) => (await fetch(`/api/compile/status/${j}`)).json().catch(() => null), started.job_id);
        if (st?.state === 'done' || st?.state === 'error') { body = st.result ?? { success: false, error: st.error }; break; }
        await page.waitForTimeout(1000);
      }
      const raw = JSON.stringify(body).slice(0, 200);
      const built = res.ok() && body.success === true;
      if (EXPECT_COMPILE_ERROR.has(id)) {
        // By design: the build must fail, say why, and nothing may run.
        r.compile = !built && /error/i.test(String(body.stderr ?? body.error ?? '')) ? 'pass' : 'fail';
        await page.waitForTimeout(1500);
        const ran = await page.evaluate(() => window.__velxioStores.useSimulatorStore.getState().boards.some((b) => b.running));
        r.simulate = ran ? 'fail' : 'n/a';
        r.notes.push('starter sketch has deliberate bugs: the compile error is the expected result; simulation not applicable');
      } else {
        r.compile = built ? 'pass' : 'fail';
        if (!built) r.notes.push(`compile ${res.status()}: ${String(body.error ?? body.stderr ?? raw).slice(0, 160)}`);
        const running = await page.waitForFunction(() => window.__velxioStores.useSimulatorStore.getState().boards.some((b) => b.running), null, { timeout: 60000 }).then(() => true, () => false);
        r.simulate = running ? 'pass' : 'fail';
        await page.locator('[data-testid="workspace-topbar"] [data-ustaad-target="stop"]').click().catch(() => {});
      }
      if (lesson.steps > 1) {
        await page.goto(`${config.baseUrl}/learn/${id}?step=1`);
        await page.waitForSelector('.ustaad-step-heading', { timeout: 60000 });
        await page.waitForTimeout(800);
        await page.goto(`${config.baseUrl}/learn/${id}`);
        await page.waitForFunction(() => new URL(location.href).searchParams.get('step') !== null, null, { timeout: 60000 });
        const step = await page.evaluate(() => new URL(location.href).searchParams.get('step'));
        r.resume = step === '1' ? 'pass' : 'fail';
        if (r.resume === 'fail') r.notes.push(`resume opened step ${step}`);
      } else r.resume = 'n/a';

      const i18nUrl = await mod('/src/ustaad/i18n/instance.ts');
      let langOk = true;
      for (const [pref, short] of [['hi-IN', 'hi'], ['ta-IN', 'ta']]) {
        await page.evaluate(async ([u, p]) => (await import(u)).setUstaadLanguage(p), [i18nUrl, pref]);
        await page.waitForFunction((pattern) => ['.ustaad-step-heading', '.ustaad-step-content']
          .every((selector) => new RegExp(pattern).test(document.querySelector(selector)?.innerText ?? '')),
          SCRIPT[short].source, { timeout: 5000 }).catch(() => {});
        const head = await page.locator('.ustaad-step-heading').first().innerText().catch(() => '');
        const body2 = await page.locator('.ustaad-step-content').first().innerText().catch(() => '');
        if (!(SCRIPT[short].test(head) && SCRIPT[short].test(body2))) {
          langOk = false;
          r.notes.push(`${short}: step not shown in ${short}`);
        }
      }
      await page.evaluate(async (u) => (await import(u)).setUstaadLanguage('en-IN'), i18nUrl);
      r.language = langOk ? 'pass' : 'fail';
    } catch (e) {
      r.notes.push(String(e).split('\n')[0].slice(0, 200));
    }
    if (pageErrors.length > errBefore) r.notes.push(`page errors: ${pageErrors.slice(errBefore).join(' | ')}`);
    results.push(r);
    const failed = ['load', 'compile', 'simulate', 'resume', 'language'].filter((k) => r[k] === 'fail');
    console.log(`${failed.length ? 'FAIL' : 'ok  '} ${id}: load=${r.load} compile=${r.compile} simulate=${r.simulate} resume=${r.resume} language=${r.language}${r.notes.length ? ' | ' + r.notes.join('; ') : ''}`);
  }
  await ctx.close();
} finally {
  await browser.close();
  const out = path.join(here, 'review', 'final');
  fs.mkdirSync(out, { recursive: true });
  const file = process.env.USTAAD_BROWSER_MATRIX ?? path.join(out, 'topic-matrix-browser.json');
  const prev = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
  const merged = [...prev.filter((p) => !results.some((r) => r.id === p.id)), ...results].sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)));
  fs.writeFileSync(file, JSON.stringify(merged, null, 1));
}
process.exit(results.some((r) => ['load', 'compile', 'simulate', 'resume', 'language'].some((k) => r[k] === 'fail')) ? 1 : 0);
