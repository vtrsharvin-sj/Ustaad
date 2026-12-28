// Task 11.16: hand-written Hindi and Tamil step text for Module 1 (topics l1-l10).
// /api/ustaad/translate is aborted, as if the provider had no credits and the network were gone.
//  - topics 1 and 4 show Tamil / Hindi text at once: no translation notice, no loading skeleton, zero translate requests
//  - topic 15 has no bundled text: English with the translation notice
//  - screenshots: review/final/bundled-<lang>-<theme>-<width>.png
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = { 'ta-IN': /[\u0B80-\u0BFF]/, 'hi-IN': /[\u0900-\u097F]/ };
const SHORT = { 'ta-IN': 'ta', 'hi-IN': 'hi' };
// Topics with bundled text in both languages, read from the same files the app bundles.
function bundledIds() {
  const dir = path.join(here, '..', 'src', 'ustaad', 'lessons', 'i18n');
  const sets = ['hi', 'ta'].map((l) => {
    const re = new RegExp(`^steps(\\.[a-z0-9]+)?\\.${l}\\.json$`);
    const ids = new Set();
    for (const f of fs.readdirSync(dir).filter((n) => re.test(n))) {
      for (const id of Object.keys(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')))) ids.add(id);
    }
    return ids;
  });
  return new Set([...sets[0]].filter((id) => sets[1].has(id)));
}
async function openTutor(page, width) {
  if (width < 768) {
    const tab = page.locator('[data-testid="mobile-tabs"] [data-tab="tutor"]');
    await tab.waitFor({ timeout: 60000 });
    await tab.click();
  }
  await page.locator('.ustaad-step-content').waitFor({ state: 'visible', timeout: 30000 });
}
export default async function run({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const out = path.join(here, 'review', 'final');
  fs.mkdirSync(out, { recursive: true });
  const errors = [];
  const check = (ok, msg) => {
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`);
    if (!ok) throw new Error('bundled-steps: ' + msg);
  };
  try {
    for (const lang of ['ta-IN', 'hi-IN']) {
      for (const theme of ['dark', 'light']) {
        for (const [width, height] of [[1366, 768], [390, 844]]) {
          const tag = `${lang}/${theme}/${width}`;
          const ctx = await browser.newContext({ viewport: { width, height } });
          await ctx.addInitScript(([t, l]) => {
            localStorage.setItem('velxio-theme', t);
            localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: l }));
          }, [theme, lang]);
          const page = await ctx.newPage();
          page.on('pageerror', (e) => errors.push(`[${tag}] ${String(e)}`));
          let translateCalls = 0;
          await page.route('**/api/ustaad/translate', (route) => {
            translateCalls++;
            return route.abort('connectionrefused');
          });
          await page.route('**/api/ustaad/tts', (r) => r.fulfill({ status: 503, body: '' }));
          await page.goto(config.baseUrl + '/about');
          await page.waitForSelector('h1');
          const url = await page.evaluate(
            () => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/ustaad/services/progressStore.ts')) ?? '/src/ustaad/services/progressStore.ts',
          );
          await page.evaluate(async (u) => (await import(u)).progressStore.setOnboarded({}), url);

          for (const id of ['l1', 'l4', 'l14', 'l19']) {
            await page.goto(`${config.baseUrl}/learn/${id}?step=0`);
            await openTutor(page, width);
            const body = await page.locator('.ustaad-step-content').innerText();
            const head = await page.locator('.ustaad-step-heading').innerText();
            check(SCRIPT[lang].test(body) && SCRIPT[lang].test(head), `${tag} ${id}: step heading and text are in the learner's language`);
            check((await page.locator('[data-testid="translation-fallback"], [data-testid="translation-loading"]').count()) === 0, `${tag} ${id}: no translation notice or skeleton`);
            // Code and values stay as written.
            if (id === 'l4') check(body.includes('pinMode(pin, OUTPUT)') && body.includes('digitalWrite(pin, HIGH)') && body.includes('1000ms'), `${tag} l4: code and values unchanged`);
            if (id === 'l1') check(body.includes('ANODE (A)') && body.includes('CATHODE (C)'), `${tag} l1: pin labels unchanged`);
            if (id === 'l14') check(body.includes('digitalWrite(13, ledOn);') && body.includes('ledOn = !ledOn;'), `${tag} l14: code unchanged`);
            if (id === 'l19') check(body.includes('analogRead(A0)') && body.includes('map(value, 0, 1023, 0, 255)'), `${tag} l19: code and values unchanged`);
            if (id === 'l14' || id === 'l19') await page.screenshot({ path: path.join(out, `bundled-m2-${SHORT[lang]}-${id}-${theme}-${width}.png`) });
            if (id === 'l1') {
              // Overflow / clipping check on the step card.
              const overflow = await page.evaluate(() => {
                const el = document.querySelector('.ustaad-step-content');
                return { x: document.documentElement.scrollWidth > document.documentElement.clientWidth, c: el ? el.scrollWidth > el.clientWidth + 1 : false };
              });
              check(!overflow.x && !overflow.c, `${tag} l1: no horizontal overflow`);
              await page.screenshot({ path: path.join(out, `bundled-${SHORT[lang]}-${theme}-${width}.png`) });
            }
          }
          check(translateCalls === 0, `${tag}: zero translate requests for bundled topics (${translateCalls})`);

          // A topic without bundled text still uses the service: English and the notice.
          const missingId = Array.from({ length: 50 }, (_, k) => `l${k + 1}`).find((id) => !bundledIds().has(id));
          if (missingId) {
            await page.goto(`${config.baseUrl}/learn/${missingId}?step=0`);
            await openTutor(page, width);
            await page.waitForSelector('[data-testid="translation-fallback"]', { timeout: 30000 });
            const eng = await page.locator('.ustaad-step-content').innerText();
            check(!SCRIPT[lang].test(eng), `${tag} ${missingId}: English fallback text`);
            check(translateCalls > 0, `${tag} ${missingId}: the network path was tried`);
            if (width === 1366 && theme === 'dark') await page.screenshot({ path: path.join(out, `bundled-${SHORT[lang]}-fallback.png`) });
          }
          await ctx.close();
        }
      }
    }
    check(errors.length === 0, `no page errors ${errors.join(' | ')}`);
  } finally {
    await browser.close();
  }
}
