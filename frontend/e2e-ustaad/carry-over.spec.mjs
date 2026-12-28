// Task 17.12: carry-over defects from the guided-wiring review, checked in the browser.
//  1. a topic loads without any 4xx response or console error (the old 404 on every topic load)
//  2. Topic 2 starts with the resistor clear of the Uno and the LED close to it
//  3. Delete with a wire selected removes only the wire, even when a part is selected under it
//  4. Reset circuit brings back a topic part the learner deleted
// Screenshots: review/final/carry-over-*.png
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { seed } from './a11y.spec.mjs';

export default async function carryOver({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'review', 'final');
  fs.mkdirSync(out, { recursive: true });
  const errors = [];
  const check = (ok, msg) => {
    console.log(`${ok ? 'ok  ' : 'FAIL'} carry-over: ${msg}`);
    if (!ok) throw new Error('carry-over: ' + msg);
  };
  try {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    await ctx.addInitScript(() => {
      localStorage.setItem('velxio-theme', 'dark');
      localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: 'en-IN' }));
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.route('**/api/ustaad/tts', (r) => r.fulfill({ status: 503, body: '' }));
    await seed(page, config.baseUrl);
    const sim = (fn, arg) => page.evaluate(([f, a]) => new Function('s', 'a', `return (${f})(s, a)`)(window.__velxioStores.useSimulatorStore.getState(), a), [fn.toString(), arg]);
    const openTopic = async (id, step) => {
      await page.goto(`${config.baseUrl}/learn/${id}?step=${step}`);
      await page.waitForFunction(() => window.__velxioStores?.useSimulatorStore.getState().components.length > 0, null, { timeout: 90000 });
      await page.waitForTimeout(2000);
    };

    // 1 + 2
    const bad = [];
    const consoleErrors = [];
    page.on('response', (r) => {
      if (r.status() >= 400 && !r.url().includes('/api/ustaad/tts')) bad.push(`${r.status()} ${r.url()}`);
    });
    page.on('console', (m) => {
      if (m.type() === 'error' && !/api\/ustaad\/tts|503/.test(m.text())) consoleErrors.push(m.text().slice(0, 160));
    });
    await openTopic('l2', 0);
    check(bad.length === 0, `topic load has no 4xx/5xx responses (${bad.join(', ')})`);
    check(consoleErrors.length === 0, `topic load logs no console errors (${consoleErrors.join(' | ')})`);
    const pos = await sim((s) => Object.fromEntries(s.components.map((c) => [c.id, [c.x, c.y]])));
    check(pos.r1[0] >= 317 && pos.led1[0] - pos.r1[0] <= 90, `Topic 2 parts start clear of the board and close together (r1 ${pos.r1}, led1 ${pos.led1})`);
    await page.screenshot({ path: path.join(out, 'carry-over-l2-layout.png') });

    // 3: a wire is selected while the part it crosses is selected too.
    await openTopic('l4', 1);
    await sim((s) => s.addWire({ id: 'co-w1', start: { componentId: 'arduino-uno', pinName: '13', x: 0, y: 0 }, end: { componentId: 'r1', pinName: '1', x: 0, y: 0 }, waypoints: [], color: 'green' }));
    await page.waitForTimeout(300);
    const res = page.locator('.canvas-content wokwi-resistor').first();
    await res.click({ force: true });
    await sim((s) => s.setSelectedWire('co-w1'));
    await page.keyboard.press('Delete');
    await page.waitForTimeout(400);
    const after = await sim((s) => ({ wires: s.wires.map((w) => w.id), parts: s.components.map((c) => c.id) }));
    check(!after.wires.includes('co-w1'), 'Delete removes the selected wire');
    check(after.parts.includes('r1') && after.parts.includes('led1'), `Delete keeps the part under the wire (${after.parts})`);

    // 4: delete a part, then Reset circuit brings it back.
    await page.keyboard.press('Escape');
    await sim((s) => s.setSelectedWire(null));
    await page.locator('.canvas-content wokwi-led').first().click({ force: true });
    await page.keyboard.press('Delete');
    await page.waitForTimeout(400);
    check(!(await sim((s) => s.components.some((c) => c.id === 'led1'))), 'the LED was deleted');
    await page.locator('[data-ustaad-target="reset-circuit"]').first().click();
    await page.getByTestId('reset-circuit-confirm').click();
    await page.waitForTimeout(600);
    check(await sim((s) => s.components.some((c) => c.id === 'led1')), 'Reset circuit brings the deleted LED back');
    await page.screenshot({ path: path.join(out, 'carry-over-reset.png') });
    await ctx.close();
    check(errors.length === 0, `no page errors (${errors.join(' | ')})`);
  } finally {
    await browser.close();
  }
}
