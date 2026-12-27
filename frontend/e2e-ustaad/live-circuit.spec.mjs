// Task 9.7: live circuit status on /learn/l2 in a fresh browser context.
//  - wires are added through the simulator store actions (the same path as wires drawn on the canvas)
//  - the wire step completes only when all 3 connections exist, and 5 XP appears exactly once
//  - Run (real compile through the backend on 127.0.0.1:8001) then completes the run step
//  - screenshots: review/final/live-circuit-*.png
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
    if (!ok) throw new Error('live-circuit: ' + msg);
  };
  const stepEvents = () =>
    page.evaluate(
      () =>
        new Promise((resolve) => {
          const open = indexedDB.open('ustaad');
          open.onsuccess = () => {
            const db = open.result;
            if (!db.objectStoreNames.contains('progress')) return resolve([]);
            const get = db.transaction('progress').objectStore('progress').get('me');
            get.onsuccess = () => resolve((get.result?.events ?? []).filter((e) => e.k === 'step').map((e) => e.key));
            get.onerror = () => resolve([]);
          };
          open.onerror = () => resolve([]);
        }),
  );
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
    await page.waitForTimeout(3000); // loader settles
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
    const progressLine = page.getByTestId('circuit-progress');
    const complete = page.getByTestId('step-complete');
    await progressLine.waitFor({ timeout: 15000 });
    check((await progressLine.innerText()).includes('0/3'), 'empty circuit shows 0/3 connections');
    check((await complete.count()) === 0, 'no completion indicator on an empty circuit');
    check(/Preview next step/.test(await page.getByTestId('next-step').innerText()), 'Next button reads "Preview next step"');
    await page.screenshot({ path: path.join(out, 'live-circuit-1-empty.png') });

    await addWire('lc-1', ['arduino-uno', '5V'], ['r1', '1']);
    await addWire('lc-2', ['r1', '2'], ['led1', 'A']);
    await page.waitForFunction(() => document.querySelector('[data-testid="circuit-progress"]')?.textContent?.includes('2/3'), null, { timeout: 5000 });
    check((await complete.count()) === 0, 'still not complete with 2 of 3 wires');
    check((await stepEvents()).length === 0, 'no XP with 2 of 3 wires');
    await page.screenshot({ path: path.join(out, 'live-circuit-2-partial.png') });

    await addWire('lc-3', ['led1', 'C'], ['arduino-uno', 'GND.1']);
    await complete.waitFor({ timeout: 3000 });
    check(true, 'step completes shortly after the third wire');
    await page.waitForTimeout(2500); // the progress write is async, and the duplicate check needs time
    const events = await stepEvents();
    check(events.filter((k) => k === 'l2#1').length === 1 && events.length === 1, `exactly one step event recorded (${events.join(',')})`);
    check(/Next step/.test(await page.getByTestId('next-step').innerText()), 'Next button now reads "Next step"');
    await page.screenshot({ path: path.join(out, 'live-circuit-3-complete.png') });

    // Run step: Next, then Run. The build goes to the real backend.
    await page.getByTestId('next-step').click();
    await page.waitForFunction(() => document.querySelector('.ustaad-step-count')?.textContent?.includes('3'));
    check((await complete.count()) === 0, 'run step is not complete on arrival');
    await page.locator('[data-ustaad-target="run"]:visible').first().click();
    await complete.waitFor({ timeout: 120000 });
    await page.waitForTimeout(1500);
    const after = await stepEvents();
    check(after.includes('l2#2') && after.filter((k) => k === 'l2#2').length === 1, `run step recorded once after compile and start (${after.join(',')})`);
    await page.screenshot({ path: path.join(out, 'live-circuit-4-run.png') });

    check(errors.length === 0, `no page errors (${errors.join(' | ')})`);
  } finally {
    await browser.close();
  }
}
