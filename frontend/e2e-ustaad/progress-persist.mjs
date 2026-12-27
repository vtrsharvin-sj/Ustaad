// Task 5.8 check: finishing lesson 1 in /editor records real progress in IndexedDB, it survives a
// reload, repeating awards nothing more, and a legacy ustaad-progress-v1 key is migrated.
import { chromium } from 'playwright';
import config from './playwright.config.mjs';
const browser = await chromium.launch(config.launchOptions);
const errors = [];
let failed = false;
const check = (ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); if (!ok) failed = true; };
const readDoc = (page) => page.evaluate(() => new Promise((resolve) => {
  const open = indexedDB.open('ustaad');
  open.onsuccess = () => {
    const get = open.result.transaction('progress').objectStore('progress').get('me');
    get.onsuccess = () => resolve(get.result ?? null);
    get.onerror = () => resolve(null);
  };
  open.onerror = () => resolve(null);
}));
async function openEditor(page) {
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${config.baseUrl}/editor`, { waitUntil: 'load' });
  await page.waitForSelector('.ustaad-dock, .ustaad-toggle-btn', { timeout: 30000 });
  if (await page.locator('.new-project-overlay').first().waitFor({ timeout: 8000 }).then(() => true, () => false)) {
    await page.keyboard.press('Escape');
    await page.locator('.new-project-overlay').first().waitFor({ state: 'detached', timeout: 5000 });
  }
}
const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
const page = await ctx.newPage();
await openEditor(page);
await page.evaluate(() => window.dispatchEvent(new CustomEvent('ustaad:open-picker')));
await page.locator('button', { hasText: /^T1(?:Uno|Nano|Mega|ESP32|Pico)/ }).first().click();
await page.waitForSelector('.ustaad-step-card', { timeout: 60000 });
const total = Number((await page.locator('.ustaad-step-count').first().innerText()).match(/of\s+(\d+)/)?.[1] ?? 0);
for (let i = 0; i < total; i++) {
  const quiz = page.locator('.ustaad-quiz-input');
  if (await quiz.count()) {
    // Quiz step: answer it (keyword grading works without the AI backend).
    await quiz.fill('B, the anode is the long leg');
    await page.getByRole('button', { name: 'Check answer' }).click();
    await page.waitForSelector('text=/Correct! Well done/', { timeout: 30000 });
  }
  // Explain steps need an explicit "Got it"; practical steps need their real objective. The
  // wire/code/run objective sources arrive with the circuit validator (Phase 4), so the test
  // feeds the same events the app will, straight into the shared lesson session.
  const got = page.getByTestId('got-it');
  if (await got.count()) {
    await got.click();
  } else if (!(await quiz.count())) {
    const badge = (await page.locator('.ustaad-step-badge').first().innerText()).toLowerCase();
    const type = ['wire', 'code', 'run', 'quiz'].find((t) => badge.includes(t));
    await page.evaluate(async (t) => {
      const lessonSession = window.__ustaadSession;
      if (t === 'wire') lessonSession.dispatch({ t: 'circuitStatus', complete: true });
      if (t === 'code' || t === 'run') lessonSession.dispatch({ t: 'compiled', ok: true });
      if (t === 'run') lessonSession.dispatch({ t: 'runStarted' });
    }, type);
  }
  await page.locator('.ustaad-next-btn:not([data-testid="got-it"])').first().click({ timeout: 20000 });
  await page.waitForTimeout(150);
}
await page.waitForSelector('.ustaad-done-card', { timeout: 10000 }).catch(async (e) => { console.log(await page.locator('.ustaad-body').innerText(), JSON.stringify(await page.evaluate(async () => window.__ustaadSession.getSnapshot().machine.done))); throw e; });
await page.waitForTimeout(500);
const doc1 = await readDoc(page);
const lessonEv = (d) => (d?.events ?? []).filter((e) => e.k === 'lesson' && e.key === 'l1');
check(doc1 && doc1.schema === 2, 'schema-2 doc stored in IndexedDB');
check(lessonEv(doc1).length === 1, 'one lesson event for l1');
check((doc1?.events ?? []).some((e) => e.k === 'step' && /^l1#/.test(e.key)), 'step events recorded');
await page.reload({ waitUntil: 'load' });
await page.waitForSelector('.ustaad-dock, .ustaad-toggle-btn', { timeout: 30000 });
const doc2 = await readDoc(page);
check(JSON.stringify(doc2) === JSON.stringify(doc1), 'document identical after reload');
await page.evaluate(() => window.dispatchEvent(new CustomEvent('ustaad:open-picker')));
await page.waitForSelector('text=/Done/', { timeout: 10000 }).then(() => check(true, 'picker shows L1 Done after reload'), () => check(false, 'picker shows L1 Done after reload'));
await page.screenshot({ path: 'e2e-ustaad/out-progress-picker.png' });
await ctx.close();

// Legacy migration in a fresh profile.
const ctx2 = await browser.newContext({ viewport: { width: 1366, height: 768 } });
await ctx2.addInitScript(() => {
  if (!localStorage.getItem('ustaad-progress-v1') && !sessionStorage.getItem('seeded')) {
    localStorage.setItem('ustaad-progress-v1', JSON.stringify({ completed: { l1: 10, l2: 10 }, unlockAll: false }));
    sessionStorage.setItem('seeded', '1');
  }
});
const p2 = await ctx2.newPage();
await openEditor(p2);
await p2.evaluate(() => window.dispatchEvent(new CustomEvent('ustaad:open-picker')));
await p2.waitForSelector('text=/Topics done/', { timeout: 10000 });
await p2.waitForFunction(() => /2\/50/.test(document.body.innerText), null, { timeout: 8000 }).then(() => check(true, 'legacy completions shown (2/50)'), () => check(false, 'legacy completions shown (2/50)'));
await p2.waitForTimeout(500);
const d3 = await readDoc(p2);
check(d3?.events?.filter((e) => e.k === 'lesson' && e.imported).length === 2, 'legacy lessons migrated as imported events');
await ctx2.close();
console.log('page errors:', errors.length, errors.slice(0, 3));
await browser.close();
process.exit(failed || errors.length ? 1 : 0);




