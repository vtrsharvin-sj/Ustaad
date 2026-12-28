// Task 17.6: the ten required learner journeys (Requirement 25.4), each in a fresh browser profile, with zero
// page errors. Narration (TTS) is stubbed to "unavailable" so no audio plays. Translation and the tutor use the
// real backend unless the journey blocks them (journey 9). Screenshots: review/final/journey-<n>-*.png
//  1 Tamil onboarding into Topic 1           6 refresh and resume
//  2 an LED topic's instructions              7 language switch mid-topic
//  3 an incorrect wire with feedback          8 creating and saving a project
//  4 a correct circuit that runs              9 AI unavailable during a topic
//  5 a quiz awarding XP exactly once         10 completing a module to unlock the next
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'review', 'final');
const TA = /[\u0B80-\u0BFF]/;
const HI = /[\u0900-\u097F]/;

export default async function journeys({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  fs.mkdirSync(out, { recursive: true });
  const errors = [];
  let passed = 0;
  const check = (ok, msg) => {
    console.log(`${ok ? 'ok  ' : 'FAIL'} journeys: ${msg}`);
    if (!ok) throw new Error('journeys: ' + msg);
  };
  const fresh = async (lang = 'en-IN', extra = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    await ctx.addInitScript(([l, x]) => {
      localStorage.setItem('velxio-theme', 'dark');
      if (!localStorage.getItem('ustaad-prefs-v1')) localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: l, ...x }));
    }, [lang, extra]);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    await page.route('**/api/ustaad/tts', (r) => r.fulfill({ status: 503, body: '' }));
    return { ctx, page };
  };
  const mod = (page, p) => page.evaluate((x) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes(x)) ?? x, p);
  const onboarded = async (page) => {
    await page.goto(config.baseUrl + '/about');
    await page.waitForSelector('h1');
    const ps = await mod(page, '/src/ustaad/services/progressStore.ts');
    await page.evaluate(async (u) => (await import(u)).progressStore.setOnboarded({}), ps);
  };
  const waitTopic = (page) => page.waitForFunction(() => window.__velxioStores?.useSimulatorStore.getState().components.length > 0, null, { timeout: 90000 });
  const addWire = async (page, id, a, b) => {
    const u = await mod(page, '/src/store/useSimulatorStore.ts');
    await page.evaluate(async ([u, id, a, b]) => (await import(u)).useSimulatorStore.getState().addWire({ id, start: { componentId: a[0], pinName: a[1], x: 0, y: 0 }, end: { componentId: b[0], pinName: b[1], x: 20, y: 20 }, waypoints: [], color: 'green' }), [u, id, a, b]);
  };
  const events = (page) =>
    page.evaluate(() => new Promise((res) => {
      const r = indexedDB.open('ustaad');
      r.onsuccess = () => {
        const g = r.result.transaction('progress').objectStore('progress').get('me');
        g.onsuccess = () => res(g.result?.events ?? []);
      };
    }));

  try {
    // 1. Tamil onboarding into Topic 1
    {
      const { ctx, page } = await fresh('ta-IN');
      await page.goto(config.baseUrl + '/');
      await page.waitForURL(/\/onboarding/, { timeout: 30000 });
      check(TA.test(await page.locator('h1').first().innerText()), '1: onboarding is in Tamil');
      for (let i = 0; i < 12 && /\/onboarding/.test(page.url()); i++) {
        const b = page.locator('button.uc-btn--primary:visible').last();
        if (!(await b.count())) break;
        await b.click();
        await page.waitForTimeout(400);
      }
      await page.waitForTimeout(800);
      console.log('    after onboarding: ' + new URL(page.url()).pathname);
      if (!/\/learn\/l1/.test(page.url())) {
        // Onboarding ended on the dashboard: start Topic 1 from there.
        if (/\/onboarding/.test(page.url())) await page.goto(config.baseUrl + '/');
        await page.waitForSelector('a[href^="/learn/l1"]', { timeout: 30000 });
        await page.locator('a[href^="/learn/l1"]').first().click();
        await page.waitForURL(/\/learn\/l1/, { timeout: 30000 });
      }
      await waitTopic(page);
      await page.locator('.ustaad-step-heading').waitFor({ timeout: 30000 });
      check(TA.test(await page.locator('.ustaad-step-heading').innerText()), '1: Topic 1 opens with Tamil step text');
      await page.screenshot({ path: path.join(out, 'journey-1-tamil-topic1.png') });
      await ctx.close();
      passed++;
    }

    // 2 + 3 + 4 + 6: LED topic instructions, a wrong wire, the correct circuit, then refresh and resume.
    {
      const { ctx, page } = await fresh('en-IN');
      await onboarded(page);
      await page.goto(config.baseUrl + '/learn/l2?step=0');
      await waitTopic(page);
      const step = page.getByTestId('step-card');
      await step.waitFor({ timeout: 30000 });
      const text = await step.innerText();
      check(/5V/.test(text) && /Resistor/i.test(text) && /Anode/.test(text), '2: the LED topic explains the 5V, resistor and anode path');
      await page.screenshot({ path: path.join(out, 'journey-2-instructions.png') });
      passed++;

      await page.goto(config.baseUrl + '/learn/l2?step=1');
      await waitTopic(page);
      await page.getByTestId('wiring-checklist').waitFor({ timeout: 30000 });
      await page.waitForTimeout(3000); // the checker and the starter circuit settle
      await addWire(page, 'j-wrong', ['arduino-uno', '13'], ['r1', '1']);
      await page.getByTestId('mistake-wrongPin').waitFor({ timeout: 5000 });
      const wrong = await page.getByTestId('mistake-wrongPin').innerText();
      check(/13/.test(wrong) && /5V/.test(wrong), '3: a wrong wire gets feedback naming the pin and the right one');
      await page.screenshot({ path: path.join(out, 'journey-3-wrong-wire.png') });
      passed++;

      const u = await mod(page, '/src/store/useSimulatorStore.ts');
      await page.evaluate(async (u) => (await import(u)).useSimulatorStore.getState().removeWire('j-wrong'), u);
      await addWire(page, 'j1', ['arduino-uno', '5V'], ['r1', '1']);
      await addWire(page, 'j2', ['r1', '2'], ['led1', 'A']);
      await addWire(page, 'j3', ['led1', 'C'], ['arduino-uno', 'GND.1']);
      await page.getByTestId('circuit-complete').waitFor({ timeout: 15000 });
      const compile = page.waitForResponse((r) => r.url().includes('/api/compile') && r.request().method() === 'POST', { timeout: 180000 });
      await page.getByTestId('celebration-run').click();
      check((await compile).ok(), '4: the correct circuit compiles');
      await page.waitForFunction(() => window.__velxioStores.useSimulatorStore.getState().boards.some((b) => b.running), null, { timeout: 60000 });
      check(true, '4: the correct circuit runs');
      await page.screenshot({ path: path.join(out, 'journey-4-runs.png') });
      passed++;

      await page.waitForTimeout(2200); // autosave
      await page.goto(config.baseUrl + '/learn/l2');
      await waitTopic(page);
      await page.waitForTimeout(1500);
      const resumed = await page.evaluate(() => ({
        step: new URL(location.href).searchParams.get('step'),
        wires: window.__velxioStores.useSimulatorStore.getState().wires.filter((w) => !w.bb).map((w) => w.id),
      }));
      check(resumed.step === '1' && ['j1', 'j2', 'j3'].every((w) => resumed.wires.includes(w)), `6: refresh resumes the step with the learner's wires (${JSON.stringify(resumed)})`);
      passed++;
      await ctx.close();
    }

    // 5. A quiz awards XP exactly once
    {
      const { ctx, page } = await fresh('en-IN');
      await onboarded(page);
      await page.goto(`${config.baseUrl}/learn/l1?step=3`);
      await page.getByTestId('quiz-card').first().waitFor({ timeout: 60000 });
      await page.getByTestId('choice-b').click();
      await page.getByTestId('check-answer').click();
      // XP is published asynchronously after the IndexedDB write.
      await page.getByTestId('quiz-xp').filter({ hasText: '+10 XP' }).waitFor({ timeout: 10000 });
      check(/\+10 XP/.test(await page.getByTestId('quiz-xp').innerText()), '5: the right answer shows +10 XP');
      await page.waitForTimeout(1200);
      await page.reload();
      await page.getByTestId('quiz-card').first().waitFor({ timeout: 60000 });
      await page.waitForTimeout(1000);
      const quizEvents = (await events(page)).filter((e) => e.k === 'quiz' && e.key === 'l1#3');
      check(quizEvents.length === 1, `5: the quiz XP is recorded exactly once (${quizEvents.length})`);
      await page.screenshot({ path: path.join(out, 'journey-5-quiz.png') });
      await ctx.close();
      passed++;
    }

    // 7. Language switch mid-topic, through the language menu
    {
      const { ctx, page } = await fresh('en-IN');
      await onboarded(page);
      await page.goto(`${config.baseUrl}/learn/l4?step=0`);
      await waitTopic(page);
      await page.locator('.ustaad-step-heading').waitFor({ timeout: 30000 });
      await page.waitForTimeout(2500); // the workspace settles
      const before = await page.evaluate(() => window.__velxioStores.useSimulatorStore.getState().components.map((c) => c.id).join());
      await page.locator('[data-testid="workspace-topbar"] button[aria-label^="Language"]').click();
      await page.waitForTimeout(500); // the menu finishes opening
      await page.locator('[role="menuitemradio"]').nth(1).click(); // English, Hindi, Tamil
      await page.waitForTimeout(800);
      check(HI.test(await page.locator('.ustaad-step-heading').innerText()), '7: the step switches to Hindi without a reload');
      const after = await page.evaluate(() => window.__velxioStores.useSimulatorStore.getState().components.map((c) => c.id).join());
      check(before === after && /\/learn\/l4/.test(page.url()), '7: the circuit and the topic stay as they were');
      await page.screenshot({ path: path.join(out, 'journey-7-language.png') });
      await ctx.close();
      passed++;
    }

    // 8. Creating and saving a project
    {
      const { ctx, page } = await fresh('en-IN');
      await onboarded(page);
      await page.goto(config.baseUrl + '/projects');
      await page.getByRole('button', { name: /New project/ }).first().click();
      await page.waitForURL(/\/projects\/[^/]+$/, { timeout: 30000 });
      await page.waitForFunction(() => window.__velxioStores?.useSimulatorStore.getState().boards.length > 0, null, { timeout: 90000 });
      await page.waitForTimeout(1200);
      const u = await mod(page, '/src/store/useEditorStore.ts');
      await page.evaluate(async (u) => { const s = (await import(u)).useEditorStore.getState(); s.setCode('// journey 8\n' + s.files[0].content); }, u);
      await page.waitForFunction(() => document.querySelector('[data-testid="workspace-topbar"] .u-save')?.getAttribute('data-state') === 'saved', null, { timeout: 15000 });
      const id = new URL(page.url()).pathname.split('/').pop();
      await page.goto(config.baseUrl + '/projects');
      await page.waitForSelector('.u-pcard__name', { timeout: 20000 });
      await page.locator(`a[href="/projects/${id}"]`).first().click();
      await page.waitForFunction(() => window.__velxioStores?.useEditorStore.getState().files.some((f) => f.content.includes('// journey 8')), null, { timeout: 60000 });
      check(true, '8: a new project is saved and opens again with the edit');
      await page.screenshot({ path: path.join(out, 'journey-8-project.png') });
      await ctx.close();
      passed++;
    }

    // 9. AI unavailable during a topic
    {
      const { ctx, page } = await fresh('en-IN');
      await page.route('**/api/ustaad/**', (r) => (r.request().url().includes('/tts') ? r.fulfill({ status: 503, body: '' }) : r.abort('connectionrefused')));
      await onboarded(page);
      await page.goto(`${config.baseUrl}/learn/l4?step=0`);
      await waitTopic(page);
      await page.getByTestId('step-card').waitFor({ timeout: 30000 });
      await page.getByTestId('ai-status-notice').first().waitFor({ timeout: 20000 });
      check((await page.getByTestId('step-card').innerText()).trim().length > 40, '9: the topic text still shows with the AI down');
      await page.getByTestId('got-it').click();
      await page.getByTestId('step-complete').waitFor({ timeout: 5000 });
      await page.getByTestId('next-step').click();
      await page.waitForTimeout(500);
      check(new URL(page.url()).searchParams.get('step') === '1', '9: the learner can carry on to the next step');
      await page.screenshot({ path: path.join(out, 'journey-9-ai-down.png') });
      await ctx.close();
      passed++;
    }

    // 10. Completing a module unlocks the next (real progress events through the progress store)
    {
      const { ctx, page } = await fresh('en-IN');
      await onboarded(page);
      const ps = await mod(page, '/src/ustaad/services/progressStore.ts');
      const unlockedBefore = await page.evaluate(async (u) => {
        const { progressStore } = await import(u);
        await progressStore.init();
        return progressStore.getSnapshot().doc.unlockedLevels;
      }, ps);
      check(!unlockedBefore.includes(2), '10: Module 2 starts locked');
      // Seven Module 1 topics including its assessment (Topic 10), each completed step by step.
      const award = await page.evaluate(async (u) => {
        const { progressStore } = await import(u);
        let last = null;
        for (const id of ['l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'l10']) {
          last = await progressStore.recordEvents([{ k: 'step', key: `${id}#0`, assisted: false }, { k: 'lesson', key: id }]);
        }
        await progressStore.flush();
        return last;
      }, ps);
      check(award.levelsUnlocked.includes(2), `10: the seventh topic with the assessment unlocks Module 2 (${JSON.stringify(award.levelsUnlocked)})`);
      await page.goto(config.baseUrl + '/learn');
      await page.waitForSelector('main h1', { timeout: 30000 });
      await page.waitForTimeout(800);
      const m2open = await page.locator('a[href^="/learn/l11"]').count();
      check(m2open > 0 || (await page.locator('[data-topic-id="l11"][data-status="available"]').count()) > 0, '10: Module 2 topics are open on the learning path');
      await page.screenshot({ path: path.join(out, 'journey-10-unlock.png'), fullPage: true });
      await ctx.close();
      passed++;
    }

    check(passed === 10, `all ten journeys completed (${passed}/10)`);
    check(errors.length === 0, `zero page errors (${errors.join(' | ')})`);
  } finally {
    await browser.close();
  }
}
