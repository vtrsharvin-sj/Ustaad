// Task 22.1: Hindi and Tamil quizzes with /api/ustaad/translate aborted (no Sarvam credits needed).
//  - l1 quiz in Tamil and Hindi at 1366x768 and 390x844: prompt, options, wrong-answer feedback, then the right answer and "+10 XP"
//  - l10 module assessment in Hindi: first question and its feedback in Hindi
//  - screenshots: review/final/quiz-hi-ta-*.png
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = { 'ta-IN': /[\u0B80-\u0BFF]/, 'hi-IN': /[\u0900-\u097F]/ };
const SHORT = { 'ta-IN': 'ta', 'hi-IN': 'hi' };
export default async function run({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const out = path.join(here, 'review', 'final');
  fs.mkdirSync(out, { recursive: true });
  const errors = [];
  const check = (ok, msg) => {
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`);
    if (!ok) throw new Error('quiz-hi-ta: ' + msg);
  };
  const newPage = async (lang, width, height) => {
    const ctx = await browser.newContext({ viewport: { width, height } });
    await ctx.addInitScript(([l]) => { localStorage.setItem('velxio-theme', 'dark'); localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: l })); }, [lang]);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`[${lang}/${width}] ${String(e)}`));
    let calls = 0;
    await page.route('**/api/ustaad/translate', (r) => { calls++; return r.abort('connectionrefused'); });
    await page.route('**/api/ustaad/tts', (r) => r.fulfill({ status: 503, body: '' }));
    await page.goto(config.baseUrl + '/about');
    await page.waitForSelector('h1');
    const url = await page.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/ustaad/services/progressStore.ts')) ?? '/src/ustaad/services/progressStore.ts');
    await page.evaluate(async (u) => (await import(u)).progressStore.setOnboarded({}), url);
    return { ctx, page, calls: () => calls };
  };
  const openQuiz = async (page, id) => {
    await page.goto(`${config.baseUrl}/learn/${id}?step=3`, { waitUntil: 'load' });
    if ((page.viewportSize()?.width ?? 1366) < 768) {
      const tab = page.locator('[data-testid="mobile-tabs"] [data-tab="tutor"]');
      await tab.waitFor({ timeout: 60000 });
      await tab.click();
    }
    await page.getByTestId('quiz-card').first().waitFor({ timeout: 60000 });
  };
  const noOverflow = (page) => page.evaluate(() => {
    const el = document.querySelector('[data-testid="quiz-card"]');
    return document.documentElement.scrollWidth <= document.documentElement.clientWidth && (!el || el.scrollWidth <= el.clientWidth + 1);
  });
  try {
    for (const lang of ['ta-IN', 'hi-IN']) {
      for (const [width, height] of [[1366, 768], [390, 844]]) {
        const tag = `${lang}/${width}`;
        const { ctx, page, calls } = await newPage(lang, width, height);
        await openQuiz(page, 'l1');
        const card = page.getByTestId('quiz-card').first();
        const prompt = await card.innerText();
        check(SCRIPT[lang].test(prompt), `${tag} l1: prompt is localized`);
        check(prompt.includes('LED'), `${tag} l1: LED stays Latin`);
        const optA = await page.getByTestId('choice-a').innerText();
        check(SCRIPT[lang].test(optA) || /GND/.test(optA), `${tag} l1: option text localized`);
        check((await page.getByTestId('quiz-english').count()) === 0, `${tag} l1: no English marker`);
        check(await noOverflow(page), `${tag} l1: no overflow`);
        // wrong answer (a), then feedback
        await page.getByTestId('choice-a').click();
        await page.getByTestId('check-answer').click();
        await page.getByTestId('quiz-feedback').waitFor({ timeout: 15000 });
        check((await page.getByTestId('quiz-feedback').getAttribute('data-correct')) === 'false', `${tag} l1: wrong answer graded wrong`);
        for (const id of ['quiz-explanation', 'quiz-retry-hint', 'quiz-concept']) {
          check(SCRIPT[lang].test(await page.getByTestId(id).innerText()), `${tag} l1: ${id} localized`);
        }
        await page.screenshot({ path: path.join(out, `quiz-hi-ta-${SHORT[lang]}-wrong-${width}.png`) });
        await page.getByTestId('quiz-retry').click();
        await page.getByTestId('choice-b').click();
        await page.getByTestId('check-answer').click();
        await page.waitForFunction(() => document.querySelector('[data-testid="quiz-xp"]')?.getAttribute('data-xp') === '10', null, { timeout: 15000 });
        const xp = await page.getByTestId('quiz-xp').innerText();
        check(/\+10 XP/.test(xp), `${tag} l1: XP shown (${xp})`);
        check(SCRIPT[lang].test(await page.getByTestId('quiz-next-action').innerText()), `${tag} l1: next action localized`);
        check(await noOverflow(page), `${tag} l1 feedback: no overflow`);
        await page.screenshot({ path: path.join(out, `quiz-hi-ta-${SHORT[lang]}-right-${width}.png`) });
        check(calls() === 0, `${tag}: zero translate requests (${calls()})`);
        await ctx.close();
      }
    }
    // l10 module assessment in Hindi
    for (const [width, height] of [[1366, 768], [390, 844]]) {
      const tag = `hi-IN/${width}`;
      const { ctx, page } = await newPage('hi-IN', width, height);
      await openQuiz(page, 'l10');
      check(SCRIPT['hi-IN'].test(await page.getByTestId('assessment-position').innerText()), `${tag} l10: progress text Hindi`);
      const card = await page.getByTestId('quiz-card').first().innerText();
      check(card.includes('LED को रेज़िस्टर की ज़रूरत क्यों होती है?'), `${tag} l10: first question in Hindi`);
      await page.getByTestId('choice-b').click();
      await page.getByTestId('quiz-submit').click();
      await page.getByTestId('quiz-feedback').waitFor({ timeout: 15000 });
      check(SCRIPT['hi-IN'].test(await page.getByTestId('quiz-explanation').innerText()), `${tag} l10: explanation Hindi`);
      check(await noOverflow(page), `${tag} l10: no overflow`);
      await page.screenshot({ path: path.join(out, `quiz-hi-ta-hi-l10-${width}.png`) });
      await ctx.close();
    }
    check(errors.length === 0, `no page errors ${errors.join(' | ')}`);
  } finally {
    await browser.close();
  }
}
