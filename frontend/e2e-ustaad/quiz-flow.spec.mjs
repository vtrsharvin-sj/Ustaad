// Task 13.5: quiz feedback, retry, XP display and the module assessment, in fresh browser contexts.
//  - l1 quiz: a wrong answer shows the hint and awards nothing; the right answer shows "+10 XP" and the store holds
//    exactly one quiz event; after a reload the same quiz shows "Already earned" and XP does not change
//  - l10 module assessment: the practical question uses the live circuit (wires added through the simulator
//    store), the assessment passes at 60% and awards the quiz XP once
//  - screenshots: review/final/quiz-*.png (dark/light, en/ta/hi, 1366 and 390)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const XP = { step: 5, assisted: 2, quiz: 10, lesson: 20 };
export default async function run({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const out = path.join(here, 'review', 'final');
  fs.mkdirSync(out, { recursive: true });
  const errors = [];
  const check = (ok, msg) => {
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`);
    if (!ok) throw new Error('quiz-flow: ' + msg);
  };
  const readDoc = (page) =>
    page.evaluate(
      () =>
        new Promise((resolve) => {
          const open = indexedDB.open('ustaad');
          open.onsuccess = () => {
            const db = open.result;
            if (!db.objectStoreNames.contains('progress')) return resolve(null);
            const get = db.transaction('progress').objectStore('progress').get('me');
            get.onsuccess = () => resolve(get.result ?? null);
            get.onerror = () => resolve(null);
          };
          open.onerror = () => resolve(null);
        }),
    );
  const xpOf = (doc) => {
    const seen = new Set();
    let total = 0;
    for (const e of doc?.events ?? []) {
      const id = `${e.k}:${e.key}`;
      if (seen.has(id)) continue;
      seen.add(id);
      total += e.k === 'step' ? (e.assisted ? XP.assisted : XP.step) : e.k === 'quiz' ? XP.quiz : XP.lesson;
    }
    return total;
  };
  const quizEvents = (doc, key) => (doc?.events ?? []).filter((e) => e.k === 'quiz' && e.key === key).length;
  const newPage = async (opts = {}) => {
    const { width = 1366, height = 768, theme = 'dark', lang = 'en-IN' } = opts;
    const ctx = await browser.newContext({ viewport: { width, height } });
    await ctx.addInitScript(([t, l]) => { localStorage.setItem('velxio-theme', t); localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: l })); }, [theme, lang]);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(String(e)));
    const appUrl = (file) => page.evaluate((f) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes(f)) ?? '/src/' + f, file);
    await page.goto(config.baseUrl + '/about');
    await page.waitForSelector('h1');
    const progressUrl = await appUrl('ustaad/services/progressStore.ts');
    await page.evaluate(async (u) => (await import(u)).progressStore.setOnboarded({}), progressUrl);
    return { ctx, page, appUrl };
  };
  const openQuiz = async (page, id) => {
    await page.goto(`${config.baseUrl}/learn/${id}?step=3`, { waitUntil: 'load' });
    const tab = page.locator('[data-testid="mobile-tabs"] [data-tab="tutor"]');
    if ((page.viewportSize()?.width ?? 1366) < 768) { await tab.waitFor({ timeout: 60000 }); await tab.click(); }
    await page.getByTestId('quiz-card').first().waitFor({ timeout: 60000 });
  };
  try {
    // ── l1: wrong, then right; reload; reopen ───────────────────────────────────────────
    {
      const { ctx, page } = await newPage();
      await openQuiz(page, 'l1');
      await page.getByTestId('choice-a').click();
      await page.getByTestId('check-answer').click();
      await page.getByTestId('quiz-feedback').waitFor({ timeout: 5000 });
      check((await page.getByTestId('quiz-feedback').getAttribute('data-correct')) === 'false', 'a wrong answer shows incorrect feedback');
      check(/longer leg|\+ leg|anode/i.test(await page.getByTestId('quiz-retry-hint').innerText()), 'the retry hint is shown');
      check((await page.getByTestId('quiz-xp').count()) === 0, 'no XP line on a wrong answer');
      check((await page.getByTestId('quiz-review').count()) === 1, 'Review the concept is offered');
      await page.waitForTimeout(800);
      check(xpOf(await readDoc(page)) === 0, 'a wrong answer awards 0 XP');
      await page.getByTestId('quiz-retry').click();
      check((await page.getByTestId('quiz-feedback').count()) === 0, 'Try again clears the feedback');
      await page.getByTestId('choice-b').click();
      await page.getByTestId('check-answer').click();
      await page.waitForFunction(() => document.querySelector('[data-testid="quiz-xp"]')?.getAttribute('data-xp') === '10', null, { timeout: 8000 });
      check(/\+10 XP/.test(await page.getByTestId('quiz-xp').innerText()), 'the right answer shows +10 XP');
      check(/Concept: LED polarity/.test(await page.getByTestId('quiz-concept').innerText()), 'the related concept is shown');
      await page.waitForTimeout(1200);
      let doc = await readDoc(page);
      check(quizEvents(doc, 'l1#3') === 1, 'exactly one quiz event is stored');
      const total = xpOf(doc);
      check(total === XP.step + XP.quiz, `XP is ${XP.step + XP.quiz} (got ${total})`);
      await page.reload({ waitUntil: 'load' });
      await page.getByTestId('quiz-card').first().waitFor({ timeout: 60000 });
      await page.getByTestId('choice-b').click();
      await page.getByTestId('quiz-submit').click();
      await page.waitForFunction(() => document.querySelector('[data-testid="quiz-xp"]')?.getAttribute('data-xp') === '0', null, { timeout: 8000 });
      check(/Already earned/.test(await page.getByTestId('quiz-xp').innerText()), 'after a reload the same answer says "Already earned"');
      await page.waitForTimeout(1000);
      doc = await readDoc(page);
      check(xpOf(doc) === total && quizEvents(doc, 'l1#3') === 1, 'no extra XP after reopening');
      await ctx.close();
    }
    // ── l10: module assessment ──────────────────────────────────────────────────────────
    {
      const { ctx, page, appUrl } = await newPage();
      await openQuiz(page, 'l10');
      check((await page.getByTestId('assessment-position').innerText()) === 'Question 1 of 5', 'the assessment starts at question 1 of 5');
      const next = () => page.getByTestId('assessment-next').click();
      await page.getByTestId('choice-b').click();
      await page.getByTestId('quiz-submit').click();
      await page.getByTestId('quiz-feedback').waitFor();
      await next();
      // Practical: build the circuit through the simulator store, then check it.
      const storeUrl = await appUrl('store/useSimulatorStore.ts');
      const wires = [['w1', ['arduino-uno', '13'], ['r1', '1']], ['w2', ['r1', '2'], ['led1', 'A']], ['w3', ['led1', 'C'], ['arduino-uno', 'GND.1']]];
      for (const [id, a, b] of wires) {
        await page.evaluate(async ([u, id, a, b]) => (await import(u)).useSimulatorStore.getState().addWire({ id: 'q-' + id, start: { componentId: a[0], pinName: a[1], x: 0, y: 0 }, end: { componentId: b[0], pinName: b[1], x: 20, y: 20 }, waypoints: [], color: 'green' }), [storeUrl, id, a, b]);
      }
      await page.waitForTimeout(400);
      await page.getByTestId('practical-check').click();
      const complete = async () => (await page.locator('.ustaad-practical__status').innerText()).includes('Circuit complete');
      check(await complete(), 'the practical question is graded from the live circuit');
      await page.getByTestId('quiz-feedback').waitFor();
      await next();
      await page.locator('input.ustaad-fill-input').fill('OUTPUT');
      await page.getByTestId('quiz-submit').click();
      await page.getByTestId('quiz-feedback').waitFor();
      await next();
      await page.getByTestId('choice-c').click();
      await page.getByTestId('quiz-submit').click();
      await page.getByTestId('quiz-feedback').waitFor();
      await next();
      await page.locator('textarea.ustaad-quiz-input').fill('It limits the current so the LED does not burn out');
      await page.getByTestId('quiz-submit').click();
      await page.getByTestId('quiz-feedback').waitFor({ timeout: 15000 });
      await next();
      check(/5 of 5/.test(await page.getByTestId('assessment-score').innerText()), 'all five questions are correct');
      await page.waitForFunction(() => document.querySelector('[data-testid="quiz-xp"]')?.getAttribute('data-xp') === '10', null, { timeout: 8000 });
      check(/\+10 XP/.test(await page.getByTestId('quiz-xp').innerText()), 'passing shows +10 XP');
      await page.screenshot({ path: path.join(out, 'quiz-assessment-pass-1366-dark-en.png') });
      await page.waitForTimeout(1200);
      const doc = await readDoc(page);
      check(quizEvents(doc, 'l10#3') === 1, 'the assessment awarded its quiz XP once');
      await ctx.close();
    }
    // ── screenshots: dark/light, en/ta/hi, 1366 and 390 ─────────────────────────────────
    for (const vp of [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) {
      for (const theme of ['dark', 'light']) {
        for (const lang of ['en-IN', 'ta-IN', 'hi-IN']) {
          const tag = `${vp.width}-${theme}-${lang.slice(0, 2)}`;
          const { ctx, page } = await newPage({ ...vp, theme, lang });
          await openQuiz(page, 'l1');
          const scrollTo = () => page.getByTestId('quiz-feedback').scrollIntoViewIfNeeded();
          await page.getByTestId('choice-a').click();
          await page.getByTestId('check-answer').click();
          await page.getByTestId('quiz-feedback').waitFor();
          await scrollTo();
          await page.screenshot({ path: path.join(out, `quiz-wrong-${tag}.png`) });
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
          check(!overflow, `[${tag}] no horizontal page overflow`);
          await page.getByTestId('quiz-retry').click();
          await page.getByTestId('choice-b').click();
          await page.getByTestId('check-answer').click();
          await page.waitForFunction(() => document.querySelector('[data-testid="quiz-xp"]')?.getAttribute('data-xp') === '10', null, { timeout: 8000 });
          await scrollTo();
          await page.screenshot({ path: path.join(out, `quiz-right-${tag}.png`) });
          await ctx.close();
        }
      }
    }
    check(errors.length === 0, `no page errors (${errors.slice(0, 2).join(' | ')})`);
  } finally {
    await browser.close();
  }
}
