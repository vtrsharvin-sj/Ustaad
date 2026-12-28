// Task 11.8: step translation with protected tokens and a cache.
// /api/ustaad/translate is mocked (a script-specific prefix is added to the text), so no Sarvam credits are used.
//  - pins, units and code reach the page unchanged, and never reach the translator
//  - a second visit (after a reload, so only IndexedDB remains) makes zero translate requests
//  - switching language keeps the step, circuit wires and code
//  - failure: English text, a notice and a working "Retry translation"
//  - screenshots: review/final/translation-{ta,hi}-*.png
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const PREFIX = { 'ta-IN': 'தமிழ்: ', 'hi-IN': 'हिंदी: ' };

export default async function run({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const out = path.join(here, 'review', 'final');
  fs.mkdirSync(out, { recursive: true });
  const errors = [];
  const check = (ok, msg) => {
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`);
    if (!ok) throw new Error('translation: ' + msg);
  };
  try {
    for (const lang of ['ta-IN', 'hi-IN']) {
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
      await ctx.addInitScript((l) => localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: l })), lang);
      const page = await ctx.newPage();
      // Topics 11-20 now have hand-written Hindi and Tamil (task 22.2). Serve that bundle empty here, so these topics
      // still exercise the runtime translation service and its fallback, which is what this spec is about.
      await page.route(/\/src\/ustaad\/lessons\/i18n\/steps\.m2\.(hi|ta)\.json/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'export default {};' }));
      page.on('pageerror', (e) => errors.push(String(e)));
      const bodies = [];
      let mode = 'ok';
      await page.route('**/api/ustaad/translate', async (route) => {
        const text = JSON.parse(route.request().postData() ?? '{}').text ?? '';
        bodies.push(text);
        if (mode === 'down') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ translated: text, error: 'provider down' }) });
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ translated: PREFIX[lang] + text }) });
      });
      await page.route('**/api/ustaad/tts', (r) => r.fulfill({ status: 503, body: '' }));

      await page.goto(config.baseUrl + '/about');
      await page.waitForSelector('h1');
      const url = await page.evaluate(
        () => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/ustaad/services/progressStore.ts')) ?? '/src/ustaad/services/progressStore.ts',
      );
      await page.evaluate(async (u) => (await import(u)).progressStore.setOnboarded({}), url);

      // Topic 14 is not bundled (Module 1 has hand-written text), so it goes through the translation service.
      await page.goto(`${config.baseUrl}/learn/l14?step=0`);
      await page.waitForSelector('.ustaad-step-content', { timeout: 30000 });
      await page.waitForFunction((p) => document.querySelector('.ustaad-step-content')?.textContent?.includes(p.trim()), PREFIX[lang], { timeout: 15000 });
      const text = await page.locator('.ustaad-step-content').innerText();
      check(text.includes('bool ledOn = false;') && text.includes('digitalWrite(13, ledOn);'), `${lang}: the code is unchanged in the translated step`);
      check(bodies.length >= 1 && bodies.every((b) => !/ledOn|digitalWrite/.test(b)), `${lang}: protected values never reached the translator (${bodies.length} request(s))`);
      check(bodies.some((b) => b.includes('\u27E6')), `${lang}: requests carry placeholders`);
      const before = bodies.length;
      await page.screenshot({ path: path.join(out, `translation-${lang === 'ta-IN' ? 'ta' : 'hi'}-step.png`) });

      // Reload: memory is gone, IndexedDB stays. No new request.
      await page.reload();
      await page.waitForSelector('.ustaad-step-content', { timeout: 30000 });
      await page.waitForFunction((p) => document.querySelector('.ustaad-step-content')?.textContent?.includes(p.trim()), PREFIX[lang], { timeout: 15000 });
      await page.waitForTimeout(500);
      check(bodies.length === before, `${lang}: second visit made zero translate requests (${bodies.length - before} new)`);

      // A different language and back keeps the lesson position.
      const stepBefore = await page.locator('[data-testid="step-progress"] .u-tutor__stepdot').count();
      check(stepBefore > 0, `${lang}: step dots present`);
      const instUrl = await page.evaluate(
        () => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/ustaad/i18n/instance.ts')) ?? '/src/ustaad/i18n/instance.ts',
      );
      await page.evaluate(async ([u]) => (await import(u)).setUstaadLanguage('en-IN'), [instUrl]);
      await page.waitForFunction((p) => !document.querySelector('.ustaad-step-content')?.textContent?.includes(p.trim()), PREFIX[lang], { timeout: 10000 });
      check(page.url().includes('step=1') || (await page.locator('.ustaad-step-heading').count()) === 1, `${lang}: switching to English keeps the same step`);
      check(/A toggle remembers state/.test(await page.locator('.ustaad-step-content').innerText()), `${lang}: English text of the same step shown`);
      await page.evaluate(async ([u, l]) => (await import(u)).setUstaadLanguage(l), [instUrl, lang]);
      await page.waitForFunction((p) => document.querySelector('.ustaad-step-content')?.textContent?.includes(p.trim()), PREFIX[lang], { timeout: 10000 });
      check(bodies.length === before, `${lang}: switching language back made no new request`);

      // Failure: a new step while the provider is down shows English, a notice and a working retry.
      mode = 'down';
      await page.goto(`${config.baseUrl}/learn/l14?step=1`);
      await page.waitForSelector('[data-testid="translation-fallback"]', { timeout: 20000 });
      const eng = await page.locator('.ustaad-step-content').innerText();
      check(!eng.includes(PREFIX[lang].trim()), `${lang}: English text shown while translation is unavailable`);
      await page.screenshot({ path: path.join(out, `translation-${lang === 'ta-IN' ? 'ta' : 'hi'}-fallback.png`) });
      const requestsDown = bodies.length;
      mode = 'ok';
      await page.click('[data-testid="translation-retry"]');
      await page.waitForFunction((p) => document.querySelector('.ustaad-step-content')?.textContent?.includes(p.trim()), PREFIX[lang], { timeout: 15000 });
      check(bodies.length > requestsDown, `${lang}: Retry translation asked again and succeeded`);
      await ctx.close();
    }
    check(errors.length === 0, `no page errors ${errors.join(' | ')}`);
  } finally {
    await browser.close();
  }
}
