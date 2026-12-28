// Task 22.3: Module 3 (l21-l30) Hindi and Tamil step text works with /api/ustaad/translate aborted.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = { 'ta-IN': /[\u0B80-\u0BFF]/, 'hi-IN': /[\u0900-\u097F]/ };
const SHORT = { 'ta-IN': 'ta', 'hi-IN': 'hi' };
const CODE = { l22: ['#define C4 262', 'int melody[] = {C4, C4, G4, G4};'], l28: ['Red + Green', '220Ω'] };
export default async function run({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const out = path.join(here, 'review', 'final');
  fs.mkdirSync(out, { recursive: true });
  const errors = [];
  const check = (ok, msg) => {
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`);
    if (!ok) throw new Error('bundled-m3: ' + msg);
  };
  try {
    for (const lang of ['ta-IN', 'hi-IN']) {
      for (const [width, height] of [[1366, 768], [390, 844]]) {
        const tag = `${lang}/${width}`;
        const ctx = await browser.newContext({ viewport: { width, height } });
        await ctx.addInitScript(([l]) => {
          localStorage.setItem('velxio-theme', 'dark');
          localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: l }));
        }, [lang]);
        const page = await ctx.newPage();
        page.on('pageerror', (e) => errors.push(`[${tag}] ${String(e)}`));
        let calls = 0;
        await page.route('**/api/ustaad/translate', (r) => { calls++; return r.abort('connectionrefused'); });
        await page.route('**/api/ustaad/tts', (r) => r.fulfill({ status: 503, body: '' }));
        await page.goto(config.baseUrl + '/about');
        await page.waitForSelector('h1');
        const url = await page.evaluate(
          () => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/ustaad/services/progressStore.ts')) ?? '/src/ustaad/services/progressStore.ts',
        );
        await page.evaluate(async (u) => (await import(u)).progressStore.setOnboarded({}), url);
        for (const id of ['l22', 'l28']) {
          await page.goto(`${config.baseUrl}/learn/${id}?step=0`);
          if (width < 768) {
            const tab = page.locator('[data-testid="mobile-tabs"] [data-tab="tutor"]');
            await tab.waitFor({ timeout: 60000 });
            await tab.click();
          }
          await page.locator('.ustaad-step-content').waitFor({ state: 'visible', timeout: 30000 });
          const body = await page.locator('.ustaad-step-content').innerText();
          const head = await page.locator('.ustaad-step-heading').innerText();
          check(SCRIPT[lang].test(body) && SCRIPT[lang].test(head), `${tag} ${id}: heading and text in the learner's language`);
          check((await page.locator('[data-testid="translation-fallback"], [data-testid="translation-loading"]').count()) === 0, `${tag} ${id}: no notice or skeleton`);
          check(CODE[id].every((c) => body.includes(c)), `${tag} ${id}: code and values unchanged`);
          await page.screenshot({ path: path.join(out, `bundled-m3-${SHORT[lang]}-${id}-${width}.png`) });
        }
        check(calls === 0, `${tag}: zero translate requests (${calls})`);
        await ctx.close();
      }
    }
    check(errors.length === 0, `no page errors ${errors.join(' | ')}`);
  } finally {
    await browser.close();
  }
}