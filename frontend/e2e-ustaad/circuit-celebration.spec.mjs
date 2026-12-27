// Task 9.15: circuit-complete celebration on /learn/l2?step=1 in a fresh browser context.
//  - wires are added through the simulator store (the same path as wires drawn on the canvas)
//  - the third wire completes the circuit: the card appears with why, expected and +5 XP, and Run is highlighted
//  - pressing "Run the simulation" really compiles and runs (backend on 127.0.0.1:8001); the "LED is lit"
//    message must agree with the LED element's real brightness
//  - reopening the finished topic shows no celebration
//  - screenshots: review/final/celebration-*.png
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
export default async function run({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const out = path.join(here, 'review', 'final');
  fs.mkdirSync(out, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const check = (ok, msg) => {
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`);
    if (!ok) throw new Error('circuit-celebration: ' + msg);
  };
  const card = page.getByTestId('circuit-complete');
  try {
    const appUrl = (file) =>
      page.evaluate(
        (f) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes(f)) ?? '/src/' + f,
        file,
      );
    await page.goto(config.baseUrl + '/about');
    await page.waitForSelector('h1');
    const progressUrl = await appUrl('ustaad/services/progressStore.ts');
    await page.evaluate(async (u) => (await import(u)).progressStore.setOnboarded({}), progressUrl);
    await page.goto(config.baseUrl + '/learn/l2?step=1');
    await page.locator('[data-ustaad-target="undo"]').waitFor({ timeout: 60000 });
    await page.waitForTimeout(3000);
    const storeUrl = await appUrl('store/useSimulatorStore.ts');
    const addWire = (id, a, b) =>
      page.evaluate(
        async ([u, id, a, b]) =>
          (await import(u)).useSimulatorStore.getState().addWire({
            id,
            start: { componentId: a[0], pinName: a[1], x: 0, y: 0 },
            end: { componentId: b[0], pinName: b[1], x: 20, y: 20 },
            waypoints: [],
            color: 'green',
          }),
        [storeUrl, id, a, b],
      );
    const ledBrightness = () =>
      page.evaluate(() => {
        const el = document.getElementById('led1');
        return el ? { brightness: el.brightness ?? null, value: el.value ?? null } : null;
      });

    await addWire('cc-1', ['arduino-uno', '5V'], ['r1', '1']);
    await addWire('cc-2', ['r1', '2'], ['led1', 'A']);
    await page.waitForTimeout(800);
    check((await card.count()) === 0, 'no celebration with 2 of 3 wires');
    await addWire('cc-3', ['led1', 'C'], ['arduino-uno', 'GND.1']);
    await card.waitFor({ timeout: 4000 });
    check(true, 'celebration card appears when the circuit becomes correct');
    check(/closed loop/.test(await page.getByTestId('celebration-why').innerText()), 'it explains why the wiring works');
    check(/Press Run/.test(await page.getByTestId('celebration-expected').innerText()), 'it explains the expected result');
    await page.getByTestId('celebration-xp').waitFor({ timeout: 4000 });
    check((await page.getByTestId('celebration-xp').innerText()) === '+5 XP', 'it shows +5 XP, the XP actually awarded');
    await page.locator('[data-ustaad-highlight="run"]').waitFor({ timeout: 3000 });
    check(true, 'the Run button is highlighted');
    await page.waitForTimeout(150); // mid-burst
    check((await page.getByTestId('spark-burst').count()) <= 1, 'at most one spark burst');
    await page.screenshot({ path: path.join(out, 'celebration-1-complete.png') });
    await page.waitForTimeout(800);
    check((await page.getByTestId('spark-burst').count()) === 0, 'the spark burst is gone within a second');

    // Run: real compile and simulation.
    const before = await ledBrightness();
    console.log('LED before Run', JSON.stringify(before));
    // Velxio's circuit solver already powers this 5V-only circuit before Run, so this is informational.
    await page.getByTestId('celebration-run').click();
    await page.getByTestId('celebration-status').waitFor({ timeout: 120000 });
    check((await page.locator('[data-ustaad-highlight="run"]').count()) === 0, 'the Run highlight ends once the simulation runs');
    await page.waitForFunction(() => /LED is lit/.test(document.querySelector('[data-testid="celebration-status"]')?.textContent ?? ''), null, { timeout: 15000 });
    const led = await ledBrightness();
    check(!!led && (led.brightness > 0.001 || led.value === true), `"LED is lit" agrees with the real LED state (${JSON.stringify(led)})`);
    await page.screenshot({ path: path.join(out, 'celebration-2-lit.png') });

    // Reopen: the topic is finished, so nothing is celebrated again.
    await page.waitForTimeout(2000);
    await page.goto(config.baseUrl + '/learn/l2?step=1');
    await page.locator('[data-ustaad-target="undo"]').waitFor({ timeout: 60000 });
    await page.waitForTimeout(4000);
    check((await card.count()) === 0, 'reopening the topic shows no celebration');
    await page.screenshot({ path: path.join(out, 'celebration-3-reopen.png') });

    // Mobile layout of the card.
    await page.setViewportSize({ width: 390, height: 844 });
    check(errors.length === 0, `no page errors (${errors.join(' | ')})`);
  } finally {
    await browser.close();
  }
}
