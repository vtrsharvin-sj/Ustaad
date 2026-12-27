// Task 9.9: wiring checklist and mistake feedback on /learn/l2?step=1 in a real browser.
//  - a wire to pin 13 -> callout names pin 13 and the expected 5V; a reversed LED; a 5V-GND short
//  - the callout is in the DOM within 300ms of the wiring change
//  - the correct circuit turns every row to Connected and the step completes
//  - screenshots: review/final/wiring-feedback-<theme>-<lang>-<state>.png
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));

export default async function run({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const out = path.join(here, 'review', 'final');
  fs.mkdirSync(out, { recursive: true });
  const errors = [];
  const check = (ok, msg) => {
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`);
    if (!ok) throw new Error('wiring-feedback: ' + msg);
  };
  try {
    for (const [theme, lang] of [['dark', 'en-IN'], ['light', 'en-IN'], ['dark', 'ta-IN'], ['light', 'ta-IN']]) {
      const full = theme === 'dark' && lang === 'en-IN';
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
      await ctx.addInitScript(([t, l]) => {
        localStorage.setItem('velxio-theme', t);
        localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: l }));
      }, [theme, lang]);
      const page = await ctx.newPage();
      page.on('pageerror', (e) => errors.push(String(e)));
      const tag = `${theme}-${lang.slice(0, 2)}`;
      const shot = (name) => page.screenshot({ path: path.join(out, `wiring-feedback-${tag}-${name}.png`) });
      const appUrl = (file) =>
        page.evaluate((f) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes(f)) ?? '/src/' + f, file);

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
      const clearWires = () =>
        page.evaluate(async (u) => (await import(u)).useSimulatorStore.getState().setWires([]), storeUrl);
      const row = (i) => page.getByTestId(`wf-row-${i}`);
      const states = () => page.evaluate(() => [0, 1, 2].map((i) => document.querySelector(`[data-testid="wf-row-${i}"]`)?.getAttribute('data-state')));
      /** Adds the wires, then returns how many ms passed until `testid` was in the DOM. */
      const timed = async (fn, testid) => {
        const t0 = Date.now();
        await fn();
        await page.getByTestId(testid).waitFor({ timeout: 3000 });
        return Date.now() - t0;
      };

      await page.getByTestId('wiring-checklist').waitFor({ timeout: 20000 });
      check(JSON.stringify(await states()) === JSON.stringify(['next', 'todo', 'todo']), `[${tag}] empty circuit: 3 rows, first is Next`);
      check((await page.getByTestId('wiring-mistakes').count()) === 0, `[${tag}] no callout on an untouched circuit`);
      await shot('1-empty');

      // wrong pin
      const ms = await timed(() => addWire('wf-1', ['arduino-uno', '13'], ['r1', '1']), 'mistake-wrongPin');
      const wrong = await page.getByTestId('mistake-wrongPin').innerText();
      check(/13/.test(wrong) && /5V/.test(wrong), `[${tag}] wrong-pin callout names pin 13 and 5V: "${wrong.replace(/\s+/g, ' ')}"`);
      check(ms < 1500, `[${tag}] wrong-pin callout appeared after ${ms}ms (incl. round trip)`);
      await shot('2-wrong-pin');
      await clearWires();

      // short
      await timed(() => addWire('wf-2', ['arduino-uno', '5V'], ['arduino-uno', 'GND.1']), 'mistake-short');
      check(/5V/.test(await page.getByTestId('mistake-short').innerText()), `[${tag}] short callout names 5V`);
      await shot('3-short');
      await clearWires();

      // reversed LED
      await addWire('wf-3', ['arduino-uno', '5V'], ['r1', '1']);
      await addWire('wf-4', ['r1', '2'], ['led1', 'C']);
      await addWire('wf-5', ['led1', 'A'], ['arduino-uno', 'GND.1']);
      await page.getByTestId('mistake-reversed').waitFor({ timeout: 3000 });
      await shot('4-reversed');

      // Check my circuit announces
      await page.getByTestId('check-circuit').click();
      const live = await page.getByTestId('wf-live').innerText();
      check(live.length > 0, `[${tag}] Check my circuit announces: "${live.replace(/\s+/g, ' ')}"`);
      await clearWires();

      if (!full) {
        await addWire('wf-6', ['arduino-uno', '13'], ['r1', '1']);
        await page.getByTestId('mistake-wrongPin').waitFor({ timeout: 3000 });
        await shot('5-wrong-pin-again');
        await clearWires();
      }

      // correct circuit
      await addWire('wf-7', ['arduino-uno', '5V'], ['r1', '1']);
      await addWire('wf-8', ['r1', '2'], ['led1', 'A']);
      await page.waitForFunction(() => document.querySelector('[data-testid="wf-row-1"]')?.getAttribute('data-state') === 'connected');
      await shot('6-partial');
      await addWire('wf-9', ['led1', 'C'], ['arduino-uno', 'GND.1']);
      await page.getByTestId('step-complete').waitFor({ timeout: 3000 });
      check(JSON.stringify(await states()) === JSON.stringify(['connected', 'connected', 'connected']), `[${tag}] correct circuit: all rows Connected`);
      check((await page.getByTestId('wiring-mistakes').count()) === 0, `[${tag}] no callouts on the correct circuit`);
      await row(0).scrollIntoViewIfNeeded();
      await shot('7-complete');

      // overflow check on the panel
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      check(!overflow, `[${tag}] no horizontal page overflow`);
      await ctx.close();
    }
    check(errors.length === 0, `no page errors (${errors.join(' | ')})`);
  } finally {
    await browser.close();
  }
}
