// Task 11.15: browser voice fallback when the Sarvam voice is unavailable (TTS mocked as 402).
//  - Listen -> "unavailable" with Retry and an explicit "Listen with browser voice" button (never automatic)
//  - clicking it: real headless Chromium either plays (voices exist) or shows the no-voice message. Which one
//    happened is printed. The text stays visible either way, and no further Sarvam request is made.
//  - a second run with an injected fake speechSynthesis shows the playing state and its "Browser voice" label.
//  - screenshots: review/final/narration-fallback-*.png (dark/light, en/ta)
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const FAKE_SYNTH = () => {
  const voices = [{ lang: 'en-GB', name: 'Fake English (test double)', default: true }];
  window.__spoken = [];
  window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  Object.defineProperty(window, 'speechSynthesis', {
    configurable: true,
    value: {
      getVoices: () => voices,
      speak: (u) => window.__spoken.push(u.text),
      cancel() {}, pause() {}, resume() {},
      addEventListener() {}, removeEventListener() {},
    },
  });
};

export default async function run({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'review', 'final');
  fs.mkdirSync(out, { recursive: true });
  const check = (ok, msg) => {
    if (!ok) throw new Error('narration-fallback: ' + msg);
  };
  const outcomes = [];
  try {
    for (const lang of ['en-IN', 'ta-IN']) {
      for (const theme of ['dark', 'light']) {
        for (const fake of lang === 'en-IN' ? [false, true] : [false]) {
          const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
          await ctx.addInitScript(
            ([l, th]) => {
              localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: l, theme: th, narration: { auto: false, speed: 1, provider: 'auto' } }));
            },
            [lang, theme],
          );
          if (fake) await ctx.addInitScript(FAKE_SYNTH);
          const page = await ctx.newPage();
          const errors = [];
          page.on('pageerror', (e) => errors.push(String(e)));
          let tts = 0;
          await page.route('**/api/ustaad/tts', (route) => {
            tts++;
            return route.fulfill({
              status: 402,
              contentType: 'application/json',
              body: JSON.stringify({ error: 'provider_unavailable', code: 'insufficient_credits', retryable: false }),
            });
          });
          await page.route('**/api/ustaad/translate', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"error":"off"}' }));
          await page.goto(config.baseUrl + '/learn/l1');
          await page.waitForSelector('.ustaad-step-card', { timeout: 45000 });
          await page.waitForTimeout(1200);

          const controls = page.locator('.ustaad-narration').first();
          const tag = `${lang === 'en-IN' ? 'en' : 'ta'}-${theme}${fake ? '-fakevoice' : ''}`;
          // Listen (Sarvam): unavailable, with the explicit browser option.
          await controls.locator('.ustaad-chip-btn').first().click();
          await page.waitForTimeout(600);
          check((await controls.getAttribute('data-narration-state')) === 'unavailable', `${tag}: expected unavailable`);
          check(tts === 1, `${tag}: expected 1 TTS request, got ${tts}`);
          const browserBtn = controls.locator('[data-narration-action=browser]');
          check((await browserBtn.count()) === 1, `${tag}: browser voice button missing`);
          if (!fake) await controls.screenshot({ path: path.join(out, `narration-fallback-unavailable-${tag}.png`) });

          await browserBtn.click();
          await page.waitForTimeout(2200); // allows the voices wait to time out
          const state = await controls.getAttribute('data-narration-state');
          check(tts === 1, `${tag}: the browser voice must not call Sarvam (requests: ${tts})`);
          check(state === 'playing' || state === 'noVoice', `${tag}: unexpected state ${state}`);
          const text = ((await controls.textContent()) ?? '').trim();
          if (state === 'playing') {
            check((await controls.getAttribute('data-narration-provider')) === 'browser', `${tag}: provider label`);
            check(/browser|ब्राउज़र|உலாவி/i.test(text), `${tag}: "Browser voice" label missing: ${text}`);
          } else {
            check(/browser|ब्राउज़र|உலாவி/i.test(text), `${tag}: no-voice message missing: ${text}`);
          }
          check((await page.locator('.ustaad-step-card').first().innerText()).length > 20, `${tag}: step text must stay visible`);
          if (fake) {
            const spoken = await page.evaluate(() => window.__spoken);
            check(spoken.length >= 1, `${tag}: fake speechSynthesis received no utterance`);
          }
          await controls.screenshot({ path: path.join(out, `narration-fallback-browser-${tag}.png`) });
          await page.screenshot({ path: path.join(out, `narration-fallback-page-${tag}.png`) });
          outcomes.push(`${tag}: ${state} | "${text.replace(/\s+/g, ' ').slice(0, 90)}"`);
          check(errors.length === 0, `${tag}: page errors: ${errors.join('; ')}`);
          await ctx.close();
        }
      }
    }
  } finally {
    await browser.close();
  }
  console.log('narration-fallback outcomes:\n  ' + outcomes.join('\n  '));
}
