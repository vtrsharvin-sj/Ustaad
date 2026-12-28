// Phase 6 checkpoint (task 14): learning and gamification review, in fresh isolated browser contexts.
// Run: node e2e-ustaad/review-phase6.mjs [journeys|shots]   (Vite on :5173, backend on :8001)
//  journeys: real flows with independent XP arithmetic (module path, XP independence, achievements, v1 import, final module)
//  shots:    every quiz kind, feedback, assessment pass/fail, topic complete, module dialog; 1366x768 + 390x844, dark+light, en/ta/hi
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import config from './playwright.config.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, 'review', 'final', 'phase6');
fs.mkdirSync(out, { recursive: true });
const mode = process.argv[2] ?? 'all';
const LANGS = { en: 'en-IN', ta: 'ta-IN', hi: 'hi-IN' };
const results = [];
const errors = [];
const check = (ok, msg) => {
  results.push({ ok, msg });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`);
  if (!ok) throw new Error('phase6: ' + msg);
};
/** XP by the documented rules, computed independently of the app's xp(). */
const xpOf = (events) => {
  const seen = new Set();
  let total = 0;
  for (const e of events) {
    const id = `${e.k}:${e.key}`;
    if (seen.has(id)) continue;
    seen.add(id);
    total += e.k === 'step' ? (e.assisted ? 2 : 5) : e.k === 'quiz' ? 10 : 20;
  }
  return total;
};
const browser = await chromium.launch(config.launchOptions);

const modUrl = (page, file) =>
  page.evaluate((f) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes(f)) ?? '/src/' + f, file);
const readDoc = async (page) => {
  const url = await modUrl(page, 'ustaad/services/progressStore.ts');
  return page.evaluate(async (u) => {
    const s = (await import(u)).progressStore;
    await s.init();
    await s.flush();
    return s.getSnapshot().doc;
  }, url);
};
const seed = async (page, events) => {
  const url = await modUrl(page, 'ustaad/services/progressStore.ts');
  await page.evaluate(async ([u, ev]) => {
    const s = (await import(u)).progressStore;
    await s.init();
    await s.recordEvents(ev);
    await s.flush();
  }, [url, events]);
};
const topicEvents = (ns) => ns.flatMap((n) => [{ k: 'step', key: `l${n}#0` }, { k: 'lesson', key: `l${n}` }]);
const newCtx = async ({ width = 1366, height = 768, theme = 'dark', lang = 'en', legacy = null } = {}) => {
  const ctx = await browser.newContext({ viewport: { width, height } });
  await ctx.addInitScript(([t, l, leg]) => {
    if (sessionStorage.getItem('p6-init')) return;
    sessionStorage.setItem('p6-init', '1');
    localStorage.setItem('velxio-theme', t);
    localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: l }));
    if (leg) localStorage.setItem('ustaad-progress-v1', JSON.stringify(leg));
  }, [theme, LANGS[lang], legacy]);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  return { ctx, page };
};
const onboard = async (page) => {
  await page.goto(config.baseUrl + '/about');
  await page.waitForSelector('h1');
  const url = await modUrl(page, 'ustaad/services/progressStore.ts');
  await page.evaluate(async (u) => (await import(u)).progressStore.setOnboarded({}), url);
};
const clearToasts = async (page) => {
  const url = await modUrl(page, 'ustaad/services/notifications.ts');
  await page.evaluate(async (u) => (await import(u)).notifications.dismissAll(), url);
};
const isMobile = (page) => (page.viewportSize()?.width ?? 1366) < 768;
const topbar = '[data-testid="lesson-workspace"] [data-testid="workspace-topbar"]';
const openTopic = async (page, id, step) => {
  await page.goto(`${config.baseUrl}/learn/${id}${step != null ? `?step=${step}` : ''}`, { waitUntil: 'load' });
  try {
    await page.waitForSelector(topbar, { timeout: 60000 });
  } catch {
    await page.reload();
    await page.waitForSelector(topbar, { timeout: 90000 });
  }
  if (isMobile(page)) await page.locator('[data-testid="mobile-tabs"] [data-tab="tutor"]').click();
  await page.waitForSelector('[data-testid="tutor-panel"]', { timeout: 30000 });
};
const shot = async (page, name) => {
  await clearToasts(page);
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(out, `${name}.png`) });
};
const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
const ack = async (page) => {
  await page.getByTestId('got-it').click({ timeout: 30000 });
  await page.getByTestId('next-step').click({ timeout: 15000 });
};
const runCompile = async (page, then = 'step-complete') => {
  await page.locator('[data-ustaad-target="run"]:visible, button[aria-label*="Run" i]:visible').first().click();
  await page.getByTestId(then).first().waitFor({ timeout: 150000 });
};
const addWires = async (page, wires) => {
  const url = await modUrl(page, 'store/useSimulatorStore.ts');
  for (const [id, a, b] of wires) {
    await page.evaluate(async ([u, id, a, b]) => (await import(u)).useSimulatorStore.getState().addWire({ id: 'p6-' + id, start: { componentId: a[0], pinName: a[1], x: 0, y: 0 }, end: { componentId: b[0], pinName: b[1], x: 20, y: 20 }, waypoints: [], color: 'green' }), [url, id, a, b]);
  }
  await page.waitForTimeout(500);
};
const L10_WIRES = [['w1', ['arduino-uno', '13'], ['r1', '1']], ['w2', ['r1', '2'], ['led1', 'A']], ['w3', ['led1', 'C'], ['arduino-uno', 'GND.1']]];
/** Expands every module card on the learning path, then counts links to a topic. */
const topicLinks = async (page, id) => {
  for (const b of await page.locator('main button[aria-expanded="false"]').all()) await b.click().catch(() => {});
  await page.waitForTimeout(300);
  return page.locator('a[href="/learn/' + id + '"], a[href^="/learn/' + id + '?"]').count();
};
const submit = async (page) => {
  await page.getByTestId('quiz-submit').click();
  await page.getByTestId('quiz-feedback').waitFor({ timeout: 20000 });
};
/** The five questions of the Module 1 assessment (Topic 10). */
const L10 = ['mcq', 'practical', 'fill', 'mistake', 'open'];
const answerL10 = async (page, i, right, tag, shots) => {
  const kind = L10[i];
  if (kind === 'mcq') await page.getByTestId(right ? 'choice-b' : 'choice-a').click();
  if (kind === 'fill') await page.locator('input.ustaad-fill-input').fill(right ? 'OUTPUT' : 'INPUT');
  if (kind === 'mistake') await page.getByTestId(right ? 'choice-c' : 'choice-a').click();
  if (kind === 'open') await page.locator('textarea.ustaad-quiz-input').fill(right ? 'It limits the current so the LED does not burn out' : 'no idea');
  if (shots) await shot(page, `quiz-assessment-${kind}-${tag}`);
  if (kind === 'practical') {
    if (right) await addWires(page, L10_WIRES);
    await page.getByTestId('practical-check').click();
    await page.getByTestId('quiz-feedback').waitFor({ timeout: 20000 });
  } else {
    await submit(page);
  }
  if (shots) await shot(page, `quiz-assessment-${kind}-${right ? 'right' : 'wrong'}-${tag}`);
  await page.getByTestId('assessment-next').click();
};

// ───────────────────────────── journeys ─────────────────────────────
async function journeys() {
  // (d) A whole module path: l1-l6 seeded, l7 finished for real, then the assessment (Topic 10) for real.
  {
    const { ctx, page } = await newCtx();
    await onboard(page);
    await seed(page, topicEvents([1, 2, 3, 4, 5, 6]));
    const seeded = xpOf((await readDoc(page)).events);
    await openTopic(page, 'l7');
    await ack(page); // explain
    await runCompile(page); // code step: real compile through /api/compile
    await page.getByTestId('next-step').click();
    await page.getByTestId('choice-b').click();
    await page.getByTestId('check-answer').click();
    await page.waitForFunction(() => document.querySelector('[data-testid="quiz-feedback"]')?.getAttribute('data-correct') === 'true', null, { timeout: 20000 });
    await page.getByTestId('next-step').click();
    await page.getByTestId('topic-done').waitFor({ timeout: 20000 });
    let doc = await readDoc(page);
    const gain7 = xpOf(doc.events) - seeded;
    check(gain7 === 45, `Topic 7 really finished: +${gain7} XP (3 steps x 5, quiz 10, topic bonus 20)`);
    check((await page.getByTestId('topic-complete-xp').getAttribute('data-xp')) === String(gain7), 'Topic 7 screen shows the same XP as the document');
    check((await page.getByTestId('module-complete').count()) === 0, 'Module 2 is NOT unlocked after 7 topics without the assessment');
    check((await page.getByTestId('topic-complete-rule').count()) === 1, 'the topic screen explains what is still needed (assessment)');
    await shot(page, 'journey-d-topic7-complete-1366-dark-en');
    // The learning path still shows Module 2 locked with the real remaining condition.
    await page.goto(config.baseUrl + '/learn');
    await page.waitForSelector('main', { timeout: 30000 });
    const txt = await page.locator('main').innerText();
    console.log('LOCKTEXT', JSON.stringify(txt.split('\n').flatMap((l, i, a) => (/unlock/i.test(l) ? a.slice(i, i + 4) : [])).slice(0, 8)));
    check(/To unlock this module\s+Complete the Module 1 assessment \(Topic 10\)/.test(txt), 'locked Module 2 says: complete the assessment (Topic 10)');
    await page.getByText('To unlock this module').first().scrollIntoViewIfNeeded();
    await shot(page, 'journey-d-module2-locked-1366-dark-en');
    check((await topicLinks(page, 'l11')) === 0, 'no link into Module 2 topics while locked');
    // The assessment, for real: explain, wire (simulator store wires), code (compile), quiz.
    await openTopic(page, 'l10');
    await ack(page);
    await addWires(page, L10_WIRES);
    await page.getByTestId('step-complete').waitFor({ timeout: 15000 });
    await page.getByTestId('next-step').click();
    await runCompile(page);
    await page.getByTestId('next-step').click();
    await page.getByTestId('assessment-position').waitFor({ timeout: 20000 });
    for (let i = 0; i < 5; i++) await answerL10(page, i, true, '1366-dark-en', i === 1);
    check(/5 of 5/.test(await page.getByTestId('assessment-score').innerText()), 'assessment passed 5 of 5 (practical graded from the live circuit)');
    await page.waitForFunction(() => document.querySelector('[data-testid="quiz-xp"]')?.getAttribute('data-xp') === '10', null, { timeout: 15000 });
    await shot(page, 'quiz-assessment-pass-1366-dark-en');
    await page.getByTestId('next-step').click();
    await page.getByTestId('topic-done').waitFor({ timeout: 20000 });
    const dlg = page.getByTestId('module-complete');
    await dlg.waitFor({ timeout: 10000 });
    check((await dlg.getAttribute('data-unlocked')) === '2', 'finishing the assessment opens the Module 2 unlocked dialog');
    await shot(page, 'journey-d-module2-unlocked-1366-dark-en');
    await page.keyboard.press('Escape');
    doc = await readDoc(page);
    const total = xpOf(doc.events);
    const lessons = new Set(doc.events.filter((e) => e.k === 'lesson').map((e) => e.key));
    check(lessons.size === 8 && lessons.has('l7') && lessons.has('l10'), `8 topics completed (${[...lessons].join(',')})`);
    check(total === seeded + gain7 + 50, `XP total ${total} = seeded ${seeded} + Topic 7 ${gain7} + Topic 10 50 (4 steps x 5, assessment 10, topic bonus 20)`);
    await page.goto(config.baseUrl + '/learn');
    await page.waitForSelector('main');
    check((await topicLinks(page, 'l11')) >= 1, 'Module 2 topics are now linked');
    await ctx.close();
  }
  // (d2) XP is independent of the unlock: a lot of XP without topics keeps Module 2 locked.
  {
    const { ctx, page } = await newCtx();
    await onboard(page);
    await seed(page, Array.from({ length: 80 }, (_, i) => ({ k: 'quiz', key: `zz#${i}` })));
    const doc = await readDoc(page);
    check(xpOf(doc.events) === 800, 'seeded 800 XP with zero completed topics');
    await page.goto(config.baseUrl + '/learn');
    await page.waitForSelector('main');
    const txt = await page.locator('main').innerText();
    check(/To unlock this module\s+Complete 7 more Module 1 topics and the Module 1 assessment \(Topic 10\)/.test(txt), 'Module 2 stays locked and says what is needed: 7 more topics + the assessment');
    check((await topicLinks(page, 'l11')) === 0, 'no link into Module 2 despite 800 XP');
    await page.getByText('To unlock this module').first().scrollIntoViewIfNeeded();
    await shot(page, 'journey-d2-xp-independent-1366-dark-en');
    await ctx.close();
  }
  // (a)-(c) opening/refresh/language, quiz retry, topic completion with real numbers: covered by xp-correctness, quiz-flow and
  // celebrations specs; here the topic-complete numbers are re-verified in the shots section.
  // (e1) Achievements: only real earned badges; no fabricated history.
  {
    const { ctx, page } = await newCtx();
    await onboard(page);
    await page.goto(config.baseUrl + '/achievements');
    await page.waitForSelector('.u-ach [data-achievement]', { timeout: 30000 });
    check((await page.locator('[data-achievement][data-earned="true"]').count()) === 0, 'fresh profile: no earned badges');
    check((await page.locator('[data-testid="ach-history"] li').count()) === 0, 'fresh profile: no history entries');
    await seed(page, topicEvents([1, 2]));
    await page.goto(config.baseUrl + '/achievements');
    await page.waitForSelector('.u-ach [data-achievement]');
    const ui = await page.$$eval('[data-achievement][data-earned="true"]', (els) => els.map((e) => e.getAttribute('data-achievement')).sort());
    const expected = await page.evaluate(async () => {
      const g = await import('/src/ustaad/core/gamification.ts');
      const { LESSONS } = await import('/src/ustaad/lessons/index.ts');
      const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('ustaad/services/progressStore.ts'));
      const s = (await import(url)).progressStore;
      return g.earnedAchievements(s.getSnapshot().doc, LESSONS).slice().sort();
    });
    check(JSON.stringify(ui) === JSON.stringify(expected), `earned badges on the page ${JSON.stringify(ui)} equal the rules applied to the document`);
    const rows = await page.locator('[data-testid="ach-history"] li').count();
    const doc = await readDoc(page);
    check(rows > 0 && rows <= doc.events.length, `history shows ${rows} rows from ${doc.events.length} real events`);
    const dates = await page.locator('[data-testid="ach-history"] .u-ach__hist-side').allInnerTexts();
    check(dates.every((d) => d.trim().length > 0), 'every history row carries a date or the imported label');
    await shot(page, 'achievements-real-1366-dark-en');
    await ctx.close();
  }
  // (e2) Imported v1 progress: migrates, level unlocked by the old rule, 'imported' labels, no fabricated dates.
  {
    const completed = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`l${i + 1}`, 10]));
    const { ctx, page } = await newCtx({ legacy: { completed, unlockAll: false } });
    await page.goto(config.baseUrl + '/about');
    await page.waitForSelector('h1');
    const doc = await readDoc(page);
    const done = new Set(doc.events.filter((e) => e.k === 'lesson').map((e) => e.key));
    check(done.size === 8, `v1 progress migrated: ${done.size} topics`);
    check(JSON.stringify(doc.unlockedLevels) === '[1,2]', `old 70-point rule kept Module 2 unlocked (${JSON.stringify(doc.unlockedLevels)})`);
    check(doc.events.every((e) => e.imported === true), 'every migrated event is flagged imported');
    await page.goto(config.baseUrl + '/learn');
    await page.waitForSelector('main');
    check((await topicLinks(page, 'l11')) >= 1, 'Module 2 is open in the learning path after the migration');
    await page.goto(config.baseUrl + '/achievements');
    await page.waitForSelector('.u-ach [data-achievement]');
    const imported = await page.locator('[data-testid="ach-history"] [data-imported="true"]').count();
    check(imported >= 1, `history rows are labelled as imported (${imported})`);
    check((await page.getByText('Imported from an earlier version').count()) >= 1, 'the "Imported from an earlier version" label is shown');
    await shot(page, 'achievements-imported-1366-dark-en');
    await ctx.close();
  }
  // (f) Final module completion → certificate link.
  {
    const { ctx, page } = await newCtx();
    await onboard(page);
    await seed(page, topicEvents(Array.from({ length: 49 }, (_, i) => i + 1)));
    await openTopic(page, 'l50');
    await ack(page);
    await runCompile(page, 'step-complete'); // run step
    await page.getByTestId('next-step').click();
    await ack(page);
    await page.getByTestId('assessment-position').waitFor({ timeout: 20000 });
    const answers = [() => page.getByTestId('choice-b').click(), () => page.locator('input.ustaad-fill-input').fill('&&'), () => page.getByTestId('choice-b').click(), () => page.getByTestId('choice-b').click(), () => page.locator('textarea.ustaad-quiz-input').fill('Every combination can behave differently, so I test all of them to be sure it works')];
    for (const a of answers) {
      await a();
      await submit(page);
      await page.getByTestId('assessment-next').click();
    }
    check(/5 of 5/.test(await page.getByTestId('assessment-score').innerText()), 'Topic 50 assessment passed');
    await page.getByTestId('next-step').click();
    await page.getByTestId('topic-done').waitFor({ timeout: 20000 });
    const dlg = page.getByTestId('module-complete');
    await dlg.waitFor({ timeout: 10000 });
    const cert = page.getByTestId('module-complete-certificate');
    check((await cert.count()) === 1, 'the final dialog links to the certificate');
    await shot(page, 'journey-f-final-module-1366-dark-en');
    await cert.click();
    await page.getByTestId('certificate').waitFor({ timeout: 20000 });
    check(new URL(page.url()).pathname === '/certificate', 'the link opens /certificate with the certificate shown');
    await shot(page, 'certificate-after-final-1366-dark-en');
    await ctx.close();
  }
}

// ───────────────────────────── screenshots ─────────────────────────────
const COMBOS = [
  { width: 1366, height: 768, theme: 'dark', lang: 'en' },
  { width: 1366, height: 768, theme: 'light', lang: 'ta' },
  { width: 1366, height: 768, theme: 'dark', lang: 'hi' },
  { width: 390, height: 844, theme: 'dark', lang: 'ta' },
  { width: 390, height: 844, theme: 'light', lang: 'hi' },
  { width: 390, height: 844, theme: 'light', lang: 'en' },
];
async function shots() {
  for (const c of COMBOS) {
    const tag = `${c.width}-${c.theme}-${c.lang}`;
    const { ctx, page } = await newCtx(c);
    await onboard(page);
    const fits = async (what) => check(await noOverflow(page), `[${tag}] ${what}: no horizontal overflow`);
    // Kinds with one question: wrong then right (mcq, truefalse, predict, fillCode, identify).
    const kinds = [
      ['mcq', 'l1', 3, async () => page.getByTestId('choice-a').click(), async () => page.getByTestId('choice-b').click()],
      ['truefalse', 'l2', 3, async () => page.getByTestId('choice-true').click(), async () => page.getByTestId('choice-false').click()],
      ['predict', 'l6', 2, async () => page.getByTestId('choice-a').click(), async () => page.getByTestId('choice-b').click()],
      ['fillCode', 'l4', 4, async () => page.locator('input.ustaad-fill-input').fill('10'), async () => page.locator('input.ustaad-fill-input').fill('1000')],
      ['identify', 'l39', 3, async () => page.getByTestId('choice-b').click(), async () => page.getByTestId('choice-a').click()],
    ];
    for (const [kind, id, step, wrong, right] of kinds) {
      await openTopic(page, id, step);
      await page.getByTestId('quiz-card').first().waitFor({ timeout: 60000 });
      await shot(page, `quiz-${kind}-question-${tag}`);
      await wrong();
      await page.getByTestId('check-answer').click();
      await page.getByTestId('quiz-feedback').waitFor({ timeout: 15000 });
      check((await page.getByTestId('quiz-feedback').getAttribute('data-correct')) === 'false', `[${tag}] ${kind}: wrong answer is marked incorrect`);
      await page.getByTestId('quiz-feedback').scrollIntoViewIfNeeded();
      await shot(page, `quiz-${kind}-incorrect-${tag}`);
      await fits(`${kind} incorrect`);
      await page.getByTestId('quiz-retry').click();
      await right();
      await page.getByTestId('check-answer').click();
      await page.waitForFunction(() => document.querySelector('[data-testid="quiz-feedback"]')?.getAttribute('data-correct') === 'true', null, { timeout: 15000 });
      await page.getByTestId('quiz-feedback').scrollIntoViewIfNeeded();
      await shot(page, `quiz-${kind}-correct-${tag}`);
      await fits(`${kind} correct`);
    }
    // Assessment: fail path, then retry and pass (covers findMistake, practical, open, fillCode, mcq).
    await openTopic(page, 'l10', 3);
    await page.getByTestId('assessment-position').waitFor({ timeout: 60000 });
    for (let i = 0; i < 5; i++) await answerL10(page, i, false, tag, i === 0 || i === 3);
    await page.getByTestId('assessment-result').waitFor({ timeout: 20000 });
    await shot(page, `quiz-assessment-fail-${tag}`);
    await fits('assessment fail');
    await page.getByTestId('assessment-retry').click();
    await page.getByTestId('assessment-position').waitFor();
    for (let i = 0; i < 5; i++) await answerL10(page, i, true, tag, i === 1 || i === 4);
    await page.getByTestId('assessment-score').waitFor();
    await shot(page, `quiz-assessment-pass-${tag}`);
    await fits('assessment pass');
    await ctx.close();
    // Topic complete + module unlock dialog in a profile one topic short of Module 2.
    {
      const { ctx: c2, page: p2 } = await newCtx(c);
      await onboard(p2);
      await seed(p2, topicEvents([2, 3, 4, 5, 6, 10]));
      const before = xpOf((await readDoc(p2)).events);
      await openTopic(p2, 'l1');
      for (let i = 0; i < 3; i++) await ack(p2);
      await p2.getByTestId('choice-b').click();
      await p2.getByTestId('check-answer').click();
      await p2.getByTestId('quiz-feedback').waitFor({ timeout: 20000 });
      await p2.getByTestId('next-step').click();
      await p2.getByTestId('topic-done').waitFor({ timeout: 20000 });
      const gained = xpOf((await readDoc(p2)).events) - before;
      const shown = Number(await p2.getByTestId('topic-complete-xp').getAttribute('data-xp'));
      check(gained === 50 && shown === 50, `[${tag}] topic screen shows +${shown} XP, document gained ${gained} (3x5 steps + 5 + quiz 10 + 20 topic bonus)`);
      console.log('XPTEXT', JSON.stringify(await p2.getByText(/^\+\d+ XP$/).evaluateAll((e) => e.map((x) => x.className + '|' + x.textContent + '|' + x.parentElement?.className))));
      check((await p2.getByText(/^\+\d+ XP$/).count()) === 0, `[${tag}] no partial-XP toast contradicts the topic total`);
      await p2.waitForTimeout(500);
      const dlg = p2.getByTestId('module-complete');
      await dlg.waitFor({ timeout: 10000 });
      await shot(p2, `module-unlock-dialog-${tag}`);
      check(await noOverflow(p2), `[${tag}] module dialog: no horizontal overflow`);
      await p2.keyboard.press('Escape');
      await dlg.waitFor({ state: 'detached', timeout: 5000 });
      await p2.getByTestId('topic-done').scrollIntoViewIfNeeded();
      await shot(p2, `topic-complete-${tag}`);
      check(await noOverflow(p2), `[${tag}] topic complete: no horizontal overflow`);
      await c2.close();
    }
  }
}

try {
  if (mode === 'all' || mode === 'journeys') await journeys();
  if (mode === 'all' || mode === 'shots') await shots();
  check(errors.length === 0, `no page errors (${errors.slice(0, 3).join(' | ')})`);
} catch (e) {
  console.error(e.stack ?? e);
  process.exitCode = 1;
} finally {
  await browser.close();
  fs.writeFileSync(path.join(out, `results-${mode}.json`), JSON.stringify(results, null, 2));
}
