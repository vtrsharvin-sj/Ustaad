// Task 9.10: circuit Undo / Redo / Reset circuit on /learn/l2.
//  - two wires added through the store, Undo and Redo through the toolbar buttons and Ctrl+Z / Ctrl+Y
//  - Reset circuit asks first, keeps the topic's setup wires, and can be undone
//  - screenshots: review/final/history-*.png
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
    if (!ok) throw new Error('circuit-history: ' + msg);
  };
  try {
    for (const theme of ['dark', 'light']) {
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
      await ctx.addInitScript((t) => localStorage.setItem('velxio-theme', t), theme);
      const page = await ctx.newPage();
      page.on('pageerror', (e) => errors.push(String(e)));
      const appUrl = (file) =>
        page.evaluate(
          (f) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes(f)) ?? '/src/' + f,
          file,
        );
      await page.goto(config.baseUrl + '/about');
      await page.waitForSelector('h1');
      const progressUrl = await appUrl('ustaad/services/progressStore.ts');
      await page.evaluate(async (u) => (await import(u)).progressStore.setOnboarded({}), progressUrl);

      await page.goto(config.baseUrl + '/learn/l2');
      const undoBtn = page.locator('[data-ustaad-target="undo"]');
      await undoBtn.waitFor({ timeout: 40000 });
      await page.waitForTimeout(2500); // loader settles
      const storeUrl = await appUrl('store/useSimulatorStore.ts');
      const wireIds = () =>
        page.evaluate(async (u) => (await import(u)).useSimulatorStore.getState().wires.map((w) => w.id), storeUrl);
      const addWire = (id) =>
        page.evaluate(
          async ([u, id]) =>
            (await import(u)).useSimulatorStore.getState().addWire({
              id,
              start: { componentId: 'arduino-uno', pinName: '5V', x: 0, y: 0 },
              end: { componentId: 'arduino-uno', pinName: 'GND.1', x: 20, y: 20 },
              waypoints: [],
              color: 'green',
            }),
          [storeUrl, id],
        );
      const redoBtn = page.locator('[data-ustaad-target="redo"]');
      const resetBtn = page.locator('[data-ustaad-target="reset-circuit"]');

      const base = await wireIds();
      check(await undoBtn.isDisabled(), `${theme}: Undo disabled before any edit`);
      check(await redoBtn.isDisabled(), `${theme}: Redo disabled before any edit`);

      await addWire('h-a');
      await page.waitForTimeout(400);
      await addWire('h-b');
      await page.waitForTimeout(400);
      check((await wireIds()).length === base.length + 2, `${theme}: two wires added`);
      check(await undoBtn.isEnabled(), `${theme}: Undo enabled after edits`);
      await page.screenshot({ path: path.join(out, `history-edited-${theme}.png`) });

      await undoBtn.click();
      check((await wireIds()).join() === [...base, 'h-a'].join(), `${theme}: Undo button removes the last wire`);
      check(await redoBtn.isEnabled(), `${theme}: Redo enabled after Undo`);
      await redoBtn.click();
      check((await wireIds()).join() === [...base, 'h-a', 'h-b'].join(), `${theme}: Redo button restores it`);

      await page.keyboard.press('Control+z');
      check((await wireIds()).join() === [...base, 'h-a'].join(), `${theme}: Ctrl+Z undoes once (not twice)`);
      await page.keyboard.press('Control+y');
      check((await wireIds()).join() === [...base, 'h-a', 'h-b'].join(), `${theme}: Ctrl+Y redoes`);
      await page.keyboard.press('Control+z');
      await page.keyboard.press('Control+Shift+z');
      check((await wireIds()).join() === [...base, 'h-a', 'h-b'].join(), `${theme}: Ctrl+Shift+Z redoes`);

      // Reset circuit: confirmation first, then the learner's wires go and the setup wires stay.
      await resetBtn.click();
      const confirm = page.locator('[data-testid="reset-circuit-confirm"]');
      await confirm.waitFor();
      check((await wireIds()).length === base.length + 2, `${theme}: nothing changes before confirming`);
      await page.waitForTimeout(500); // dialog fade-in finishes
      await page.screenshot({ path: path.join(out, `history-reset-dialog-${theme}.png`) });
      await confirm.click();
      await page.waitForTimeout(300);
      const after = await wireIds();
      check(after.join() === base.join(), `${theme}: Reset circuit keeps only the setup wires (base=${base} after=${after})`);
      await page.screenshot({ path: path.join(out, `history-after-reset-${theme}.png`) });
      await undoBtn.click();
      check((await wireIds()).join() === [...base, 'h-a', 'h-b'].join(), `${theme}: Undo brings the wires back after a reset`);
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
  check(errors.length === 0, 'no page errors: ' + errors.join(' | '));
}
