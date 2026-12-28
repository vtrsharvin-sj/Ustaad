// Task 11.6: narration with an unavailable voice service.
//  - /api/ustaad/tts answers 402 JSON; auto narration is on; stepping through five steps issues at most
//    one TTS request and raises at most one notice
//  - Listen shows the unavailable state with Retry; Retry makes one new request
//  - the speed chips and the mute button work
export default async function run({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const check = (ok, msg) => {
    if (!ok) throw new Error('narration: ' + msg);
  };
  try {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    await ctx.addInitScript(() => {
      localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ narration: { auto: true, speed: 1 } }));
      // Count every time the voice notice is added to the page.
      window.__voiceNotices = 0;
      const seen = new WeakSet();
      new MutationObserver(() => {
        document.querySelectorAll('[data-notification-key="voice-unavailable"]').forEach((el) => {
          if (!seen.has(el)) { seen.add(el); window.__voiceNotices++; }
        });
      }).observe(document, { childList: true, subtree: true });
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    let ttsRequests = 0;
    await page.route('**/api/ustaad/tts', (route) => {
      ttsRequests++;
      return route.fulfill({
        status: 402,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'provider_unavailable', code: 'payment_required', retryable: false }),
      });
    });
    // Keep translation and chat out of the way.
    await page.route('**/api/ustaad/translate', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"error":"off"}' }));

    await page.goto(config.baseUrl + '/learn/l1');
    await page.waitForSelector('.ustaad-step-card', { timeout: 45000 });
    await page.waitForTimeout(1500);

    const dots = page.locator('.u-tutor__stepdot');
    const n = await dots.count();
    check(n >= 4, `expected at least 4 steps, found ${n}`);
    for (let i = 1; i < Math.min(n, 6); i++) {
      await dots.nth(i).click();
      await page.waitForTimeout(400);
    }
    await page.waitForTimeout(800);
    check(ttsRequests <= 1, `expected at most 1 TTS request while stepping, got ${ttsRequests}`);
    const notices = await page.evaluate(() => window.__voiceNotices);
    check(notices <= 1, `expected at most 1 voice notice, got ${notices}`);

    // After the first failure the current step shows the unavailable state, with Retry and no new request.
    const controls = page.locator('.ustaad-narration').first();
    check((await controls.getAttribute('data-narration-state')) === 'unavailable', 'tutor should show the unavailable state');
    check(ttsRequests <= 1, `no further requests expected (got ${ttsRequests})`);
    check(((await controls.textContent()) ?? '').length > 0, 'unavailable status text missing');
    const before = ttsRequests;
    await controls.getByRole('button', { name: /retry/i }).click();
    await page.waitForTimeout(800);
    check(ttsRequests === before + 1, `Retry should make exactly one request (${before} -> ${ttsRequests})`);

    // Speed chips and mute.
    await controls.getByRole('button', { name: '1.5×' }).click();
    check((await controls.getByRole('button', { name: '1.5×' }).getAttribute('aria-pressed')) === 'true', 'speed chip not pressed');
    const prefs = await page.evaluate(() => JSON.parse(localStorage.getItem('ustaad-prefs-v1')).narration.speed);
    check(prefs === 1.5, `speed not saved: ${prefs}`);
    const mute = controls.locator('.ustaad-narration__mute');
    await mute.click();
    check((await mute.getAttribute('aria-pressed')) === 'true', 'mute not pressed');
    const stillAuto = await page.evaluate(() => JSON.parse(localStorage.getItem('ustaad-prefs-v1')).narration.auto);
    check(stillAuto === true, 'mute must not change the saved preference');

    check(errors.length === 0, 'page errors: ' + errors.join('; '));
    await ctx.close();
  } finally {
    await browser.close();
  }
}

