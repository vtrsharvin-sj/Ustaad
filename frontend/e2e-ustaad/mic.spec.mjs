// Task 11.13: voice input in a real browser, using Chromium's fake microphone and a mocked speech-to-text route.
//  - record -> "Stop & send" -> transcribing -> the transcript is in the message box (not sent) and has focus
//  - Cancel while recording makes no STT request
//  - microphone permission denied: recovery text, Try again
//  - STT unavailable (402): one message, mic disabled, no repeated requests
//  - screenshots: review/final/mic-*.png (dark/light, en/ta; recording and denied states)
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const FAKE_MEDIA_ARGS = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'];

export default async function run({ chromium, config }) {
  const browser = await chromium.launch({
    ...config.launchOptions,
    args: [...(config.launchOptions.args ?? []), ...FAKE_MEDIA_ARGS],
  });
  const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'review', 'final');
  fs.mkdirSync(out, { recursive: true });
  const check = (ok, msg) => { if (!ok) throw new Error('mic: ' + msg); };
  const outcomes = [];

  async function open(ctxOpts, lang, theme, sttHandler, viewport = { width: 1366, height: 768 }) {
    const ctx = await browser.newContext({ viewport, ...ctxOpts });
    await ctx.addInitScript(([l, th]) => {
      localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: l, theme: th, narration: { auto: false, speed: 1, provider: 'auto' } }));
    }, [lang, theme]);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const stats = { stt: 0 };
    await page.route('**/api/ustaad/health', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ai_available":true}' }));
    await page.route('**/api/ustaad/translate', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"error":"off"}' }));
    await page.route('**/api/ustaad/stt', async (r) => { stats.stt++; await sttHandler(r); });
    await page.goto(config.baseUrl + '/learn/l1');
    await page.waitForSelector('.ustaad-step-card', { state: 'attached', timeout: 45000 });
    await page.waitForSelector('[data-testid="mic"]', { state: 'attached', timeout: 15000 });
    // Let the lesson finish loading: a step change on purpose cancels a recording.
    await page.waitForTimeout(3000);
    return { ctx, page, errors, stats };
  }
  const okStt = async (r) => {
    await new Promise((x) => setTimeout(x, 700));
    await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ transcript: 'What does the resistor do?' }) });
  };

  try {
    // 1. Happy path + cancel + screenshots of the recording state, in four theme/language combinations.
    for (const [lang, theme] of [['en-IN', 'dark'], ['en-IN', 'light'], ['ta-IN', 'dark'], ['ta-IN', 'light']]) {
      const tag = `${lang === 'en-IN' ? 'en' : 'ta'}-${theme}`;
      const { ctx, page, errors, stats } = await open({ permissions: ['microphone'] }, lang, theme, okStt);
      const mic = page.locator('[data-testid="mic"]');
      const panel = page.locator('[data-testid="voice-panel"]');
      check((await mic.getAttribute('aria-pressed')) === 'false', `${tag}: idle mic should not be pressed`);

      await mic.focus();
      await page.keyboard.press('Enter');
      await page.waitForSelector('[data-voice-state="recording"][data-testid="voice-panel"]', { state: 'attached', timeout: 8000 });
      check((await mic.getAttribute('aria-pressed')) === 'true', `${tag}: mic should be pressed while recording`);
      await page.waitForTimeout(1600);
      const timer = (await page.locator('[data-testid="mic-timer"]').textContent()) ?? '';
      check(/0:0[1-9]/.test(timer), `${tag}: timer should be running, got "${timer}"`);
      const level = await page.locator('[data-testid="mic-level"]').count();
      check(level === 1, `${tag}: level meter present`);
      await page.screenshot({ path: path.join(out, `mic-recording-${tag}.png`) });

      // Cancel: no STT request.
      await page.locator('[data-testid="mic-cancel"]').click();
      await page.waitForSelector('[data-voice-state="idle"][data-testid="voice-panel"]', { state: 'attached', timeout: 5000 });
      check(stats.stt === 0, `${tag}: cancel must not send audio (stt=${stats.stt})`);

      // Record again and send.
      await page.keyboard.press('Enter');
      await page.waitForSelector('[data-voice-state="recording"][data-testid="voice-panel"]', { state: 'attached', timeout: 8000 });
      await page.waitForTimeout(1200);
      await page.locator('[data-testid="mic-stop"]').click();
      await page.waitForSelector('[data-voice-state="transcribing"][data-testid="voice-panel"]', { state: 'attached', timeout: 4000 });
      if (tag === 'en-dark') await page.screenshot({ path: path.join(out, `mic-transcribing-${tag}.png`) });
      await page.waitForSelector('[data-voice-state="idle"][data-testid="voice-panel"]', { state: 'attached', timeout: 8000 });
      const box = page.locator('textarea.u-tutor__textarea');
      check((await box.inputValue()) === 'What does the resistor do?', `${tag}: transcript should be in the composer`);
      check(await box.evaluate((el) => el === document.activeElement), `${tag}: composer should have focus`);
      check(stats.stt === 1, `${tag}: exactly one STT request, got ${stats.stt}`);
      check(errors.length === 0, `${tag}: page errors ${errors.join('; ')}`);
      outcomes.push(`${tag}: record/cancel/transcribe ok`);
      await ctx.close();
    }

    // 2. Permission denied: override getUserMedia to reject (also what a blocked site gives).
    for (const [lang, theme] of [['en-IN', 'dark'], ['ta-IN', 'light']]) {
      const tag = `${lang === 'en-IN' ? 'en' : 'ta'}-${theme}`;
      const { ctx, page } = await open({}, lang, theme, okStt);
      await page.evaluate(() => {
        navigator.mediaDevices.getUserMedia = () => Promise.reject(Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' }));
      });
      await page.locator('[data-testid="mic"]').focus();
      await page.keyboard.press('Enter');
      await page.waitForSelector('[data-testid="mic-error"][data-error="denied"]', { timeout: 5000 });
      const txt = (await page.locator('[data-testid="mic-error"]').textContent()) ?? '';
      check(txt.length > 30, `${tag}: recovery text expected`);
      check(await page.locator('[data-testid="mic-retry"]').isVisible(), `${tag}: Try again visible`);
      check(await page.locator('[data-testid="mic-retry"]').evaluate((el) => el === document.activeElement), `${tag}: focus moves to Try again`);
      await page.screenshot({ path: path.join(out, `mic-denied-${tag}.png`) });
      // Allow it again and retry: now recording starts.
      await page.evaluate(() => { delete navigator.mediaDevices.getUserMedia; });
      await ctx.grantPermissions(['microphone']);
      await page.locator('[data-testid="mic-retry"]').click();
      await page.waitForSelector('[data-voice-state="recording"][data-testid="voice-panel"]', { state: 'attached', timeout: 8000 });
      await page.locator('[data-testid="mic-cancel"]').click();
      outcomes.push(`${tag}: denied -> recovery -> retry ok`);
      await ctx.close();
    }

    // 3. STT unavailable (402 credits): one message, mic disabled, no repeated requests.
    {
      const { ctx, page, stats } = await open({ permissions: ['microphone'] }, 'en-IN', 'dark', async (r) => {
        await r.fulfill({ status: 402, contentType: 'application/json', body: JSON.stringify({ error: 'provider_unavailable', code: 'insufficient_credits', retryable: false }) });
      });
      await page.locator('[data-testid="mic"]').focus();
      await page.keyboard.press('Enter');
      await page.waitForSelector('[data-voice-state="recording"][data-testid="voice-panel"]', { state: 'attached', timeout: 8000 });
      await page.waitForTimeout(1200);
      await page.locator('[data-testid="mic-stop"]').click();
      await page.waitForSelector('[data-testid="mic-error"][data-error="unavailable"]', { timeout: 8000 });
      check(((await page.locator('[data-testid="mic-error"]').textContent()) ?? '').includes('unavailable'), 'unavailable text');
      check(await page.locator('[data-testid="mic"]').isDisabled(), 'mic disabled when STT unavailable');
      await page.waitForTimeout(800);
      check(stats.stt === 1, `exactly one STT request after a 402, got ${stats.stt}`);
      await page.screenshot({ path: path.join(out, 'mic-unavailable-en-dark.png') });
      outcomes.push('402: single request, mic disabled');
      await ctx.close();
    }

    // 4. Mobile: the recording line wraps and its buttons are at least 44px tall.
    {
      const { ctx, page } = await open({ permissions: ['microphone'], hasTouch: true, isMobile: true }, 'ta-IN', 'dark', okStt, { width: 390, height: 844 });
      await page.locator('[data-testid="mobile-tabs"] [data-tab="tutor"]').click();
      await page.waitForSelector('[data-testid="mic"]', { state: 'visible', timeout: 10000 });
      await page.locator('[data-testid="mic"]').tap();
      await page.waitForSelector('[data-voice-state="recording"][data-testid="voice-panel"]', { state: 'attached', timeout: 8000 });
      await page.waitForTimeout(500);
      const heights = await page.locator('[data-testid="mic-stop"], [data-testid="mic-cancel"], [data-testid="mic"]').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
      check(heights.every((h) => h >= 44), `touch targets >= 44px, got ${heights}`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      check(!overflow, 'no horizontal overflow at 390');
      await page.screenshot({ path: path.join(out, 'mic-recording-mobile-ta-dark.png') });
      outcomes.push(`mobile: touch targets ${heights}`);
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
  console.log('mic outcomes:\n  ' + outcomes.join('\n  '));
}
