// Task 22.6: wire-step hints, the solution and the circuit-complete explanation are in Hindi and Tamil with
// /api/ustaad/translate aborted. Topic 4 (Blink an LED), wire step 1, at desktop and phone widths.
// Screenshots: review/final/bundled-circuits-*.png
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = { 'ta-IN': /[\u0B80-\u0BFF]/, 'hi-IN': /[\u0900-\u097F]/ };
const L4_WIRES = [
  ['w1', ['arduino-uno', '13'], ['r1', '1']],
  ['w2', ['r1', '2'], ['led1', 'A']],
  ['w3', ['led1', 'C'], ['arduino-uno', 'GND.1']],
];

export default async function run({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const out = path.join(here, 'review', 'final');
  fs.mkdirSync(out, { recursive: true });
  const errors = [];
  const check = (ok, msg) => {
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`);
    if (!ok) throw new Error('bundled-circuits: ' + msg);
  };
  try {
    for (const lang of ['hi-IN', 'ta-IN']) {
      for (const [width, height] of [[1366, 768], [390, 844]]) {
        const tag = `${lang}/${width}`;
        const ctx = await browser.newContext({ viewport: { width, height } });
        await ctx.addInitScript(([l]) => {
          localStorage.setItem('velxio-theme', 'dark');
          localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: l, wiringDifficulty: 'guided' }));
        }, [lang]);
        const page = await ctx.newPage();
        page.on('pageerror', (e) => errors.push(`[${tag}] ${String(e)}`));
        let calls = 0;
        await page.route('**/api/ustaad/translate', (r) => { calls++; return r.abort('connectionrefused'); });
        await page.route('**/api/ustaad/tts', (r) => r.fulfill({ status: 503, body: '' }));
        await page.goto(config.baseUrl + '/about');
        await page.waitForSelector('h1');
        const modUrl = (p) =>
          page.evaluate((x) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes(x)) ?? x, `/src/ustaad/${p}`);
        const ps = await modUrl('services/progressStore.ts');
        await page.evaluate(async (u) => (await import(u)).progressStore.setOnboarded({}), ps);

        await page.goto(`${config.baseUrl}/learn/l4?step=1`);
        await page.waitForFunction(() => window.__velxioStores?.useSimulatorStore.getState().components.length > 0, null, { timeout: 90000 });
        if (width < 768) {
          const tab = page.locator('[data-testid="mobile-tabs"] [data-tab="tutor"]');
          await tab.waitFor({ timeout: 60000 });
          await tab.click();
        }
        const hintBtn = page.getByTestId('hint-button');
        await hintBtn.waitFor({ timeout: 30000 });
        for (let i = 1; i <= 3; i++) {
          await hintBtn.click();
          const hint = page.getByTestId(`hint-${i}`);
          await hint.waitFor({ timeout: 10000 });
          const text = await hint.innerText();
          check(SCRIPT[lang].test(text), `${tag}: hint ${i} is in the learner's language`);
          if (i === 3) check(text.includes('13') && text.includes('r1'), `${tag}: hint 3 keeps pin 13 and r1`);
        }
        await page.getByTestId('show-solution').click();
        await page.getByTestId('confirm-solution').click();
        const sol = await page.getByTestId('hint-solution').innerText();
        check(SCRIPT[lang].test(sol) && sol.includes('GND') && sol.includes('led1'), `${tag}: solution in the learner's language with GND and led1`);
        check((await page.locator('[data-testid="translation-fallback"], [data-testid="translation-loading"]').count()) === 0, `${tag}: no fallback notice or skeleton`);
        await page.screenshot({ path: path.join(out, `bundled-circuits-hints-${lang.slice(0, 2)}-${width}.png`) });

        // Build the circuit: the celebration explains it in the learner's language.
        const sim = await page.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/store/useSimulatorStore.ts')) ?? '/src/store/useSimulatorStore.ts');
        for (const [id, a, b] of L4_WIRES) {
          await page.evaluate(async ([u, id, a, b]) => (await import(u)).useSimulatorStore.getState().addWire({ id: 'bc-' + id, start: { componentId: a[0], pinName: a[1], x: 0, y: 0 }, end: { componentId: b[0], pinName: b[1], x: 20, y: 20 }, waypoints: [], color: 'green' }), [sim, id, a, b]);
        }
        const why = page.getByTestId('celebration-why');
        await why.waitFor({ timeout: 20000 });
        const whyText = await why.innerText();
        const exp = await page.getByTestId('celebration-expected').innerText();
        check(SCRIPT[lang].test(whyText) && SCRIPT[lang].test(exp), `${tag}: circuit-complete explanation in the learner's language`);
        check(whyText.includes('13') && exp.includes('Run'), `${tag}: explanation keeps pin 13 and Run`);
        await page.screenshot({ path: path.join(out, `bundled-circuits-complete-${lang.slice(0, 2)}-${width}.png`) });
        check(calls === 0, `${tag}: zero translate requests (${calls})`);
        await ctx.close();
      }
    }
    check(errors.length === 0, `no page errors ${errors.join(' | ')}`);
  } finally {
    await browser.close();
  }
}
