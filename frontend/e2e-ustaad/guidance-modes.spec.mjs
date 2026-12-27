// Task 9.14: Guided / Practice / Challenge wiring modes on /learn/l2?step=1, and the forced Challenge mode on the
// Module assessment topic /learn/l10?step=1.
//  - Guided: rings on the next pins, animated path, full checklist, hints on
//  - Practice: no rings, full checklist, hints on
//  - Challenge: count only, no hints until Check my circuit; Check my circuit unlocks the list and hints
//  - switching mode keeps the parts on the canvas
//  - l10: fixed to Challenge whatever the learner default is, and says so
//  - zero page errors; screenshots in review/final/guidance-*.png
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export default async function run({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'review', 'final');
  fs.mkdirSync(out, { recursive: true });
  const errors = [];
  const check = (ok, msg) => {
    if (!ok) throw new Error('guidance-modes: ' + msg);
  };

  async function open(url, { theme = 'dark', lang = 'en-IN', diff = 'guided', vp = { width: 1366, height: 768 } } = {}) {
    const ctx = await browser.newContext({ viewport: vp });
    await ctx.addInitScript(
      ({ theme, lang, diff }) => {
        localStorage.setItem('velxio-theme', theme);
        const prefs = JSON.parse(localStorage.getItem('ustaad-prefs-v1') || '{}');
        localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ ...prefs, lang, wiringDifficulty: diff }));
      },
      { theme, lang, diff },
    );
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`${config.baseUrl}${url}`);
    await page.waitForSelector('.canvas-content [data-component-id], .canvas-content [data-board-id]', { state: 'attached', timeout: 40000 });
    await page.waitForSelector('[data-testid="difficulty-select"]', { state: 'attached', timeout: 20000 });
    await page.waitForTimeout(1500);
    return { ctx, page };
  }
  const count = (page, sel) => page.locator(sel).count();
  const parts = (page) => count(page, '.canvas-content [data-component-id]');
  const radio = (page, name) => page.getByRole('radio', { name, exact: true });
  const shot = (page, name) => page.screenshot({ path: path.join(out, `guidance-${name}.png`) });

  // ───────────── l2 in all three modes, switched live ─────────────
  {
    const { ctx, page } = await open('/learn/l2?step=1');
    const partCount = await parts(page);
    check(partCount > 0, 'no parts on the canvas');

    // Guided
    check((await page.locator('[data-testid="difficulty-select"]').getAttribute('data-mode')) === 'guided', 'default is not guided');
    await page.waitForSelector('[data-wg-ring]', { state: 'attached', timeout: 20000 });
    check((await count(page, '[data-wg-ring]')) === 2, 'guided: expected two rings');
    check((await count(page, '[data-testid="wg-path"]')) === 1, 'guided: expected the path');
    check((await count(page, '[data-testid^="wf-row-"]')) === 3, 'guided: expected 3 checklist rows');
    check(!(await page.getByTestId('hint-button').isDisabled()), 'guided: hint button disabled');
    await shot(page, 'guided');

    // Practice
    await radio(page, 'Practice').click();
    await page.waitForTimeout(500);
    check((await count(page, '[data-wg-ring]')) === 0, 'practice: rings still shown');
    check((await count(page, '[data-testid="wg-path"]')) === 0, 'practice: path still shown');
    check((await count(page, '[data-testid^="wf-row-"]')) === 3, 'practice: expected 3 checklist rows');
    check(!(await page.getByTestId('hint-button').isDisabled()), 'practice: hint button disabled');
    check((await parts(page)) === partCount, 'practice: parts changed');
    await shot(page, 'practice');

    // Hint 1 in Practice, then Challenge: the hint stays, the next hint is off
    await page.getByTestId('hint-button').click();
    check((await count(page, '[data-testid="hint-1"]')) === 1, 'hint 1 not shown');

    // Challenge
    await radio(page, 'Challenge').click();
    await page.waitForTimeout(500);
    check((await count(page, '[data-wg-ring]')) === 0, 'challenge: rings shown');
    check((await count(page, '[data-testid^="wf-row-"]')) === 0, 'challenge: checklist rows shown before checking');
    check(/0\/3/.test(await page.getByTestId('circuit-progress').innerText()), 'challenge: count missing');
    check((await count(page, '[data-testid="hint-1"]')) === 1, 'challenge: earlier hint was dropped');
    check(await page.getByTestId('hint-button').isDisabled(), 'challenge: hint button enabled');
    const off = await page.getByTestId('hint-off').innerText();
    check(off === 'Hints are off in Challenge mode until you check your circuit', `challenge: hint text "${off}"`);
    check((await parts(page)) === partCount, 'challenge: parts changed');
    await shot(page, 'challenge');

    await page.getByTestId('check-circuit').click();
    await page.waitForTimeout(500);
    check((await count(page, '[data-testid^="wf-row-"]')) === 3, 'challenge: list not shown after checking');
    check(!(await page.getByTestId('hint-button').isDisabled()), 'challenge: hints still off after checking');
    await shot(page, 'challenge-checked');

    // Back to Guided: rings return
    await radio(page, 'Guided').click();
    await page.waitForSelector('[data-wg-ring]', { state: 'attached', timeout: 10000 });
    check((await parts(page)) === partCount, 'guided again: parts changed');
    await ctx.close();
  }

  // ───────────── l10: Module assessment, fixed to Challenge ─────────────
  for (const [theme, lang] of [['dark', 'en-IN'], ['light', 'ta-IN']]) {
    const { ctx, page } = await open('/learn/l10?step=1', { theme, lang, diff: 'guided' });
    const sel = page.getByTestId('difficulty-select');
    check((await sel.getAttribute('data-mode')) === 'challenge', `l10 ${lang}: not challenge`);
    check((await sel.getAttribute('data-forced')) !== null, `l10 ${lang}: not marked forced`);
    check((await count(page, '[data-testid="difficulty-forced"]')) === 1, `l10 ${lang}: forced note missing`);
    check((await count(page, '[data-wg-ring]')) === 0, `l10 ${lang}: rings shown`);
    check((await count(page, '[data-testid^="wf-row-"]')) === 0, `l10 ${lang}: checklist rows shown`);
    const radios = sel.getByRole('radio');
    check((await radios.nth(0).isDisabled()) && (await radios.nth(1).isDisabled()) && !(await radios.nth(2).isDisabled()), `l10 ${lang}: radios not locked`);
    if (lang === 'en-IN') check(await page.getByTestId('hint-button').isDisabled(), 'l10: hints enabled');
    await shot(page, `assessment-${theme}-${lang}`);
    await ctx.close();
  }

  // ───────────── mobile Hindi: description wraps, no overflow ─────────────
  {
    const { ctx, page } = await open('/learn/l2?step=1', { lang: 'hi-IN', vp: { width: 390, height: 844 } });
    const tab = page.getByRole('tab', { name: /tutor|ट्यूटर|ஆசிரியர்|उस्ताद/i });
    if (await tab.count()) await tab.first().click();
    await page.waitForTimeout(500);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over <= 0, `mobile hi: horizontal overflow ${over}px`);
    await shot(page, 'mobile-hi');
    await ctx.close();
  }

  await browser.close();
  check(errors.length === 0, `page errors: ${errors.join(' | ')}`);
}
