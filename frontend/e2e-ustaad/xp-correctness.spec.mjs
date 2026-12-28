// Task 21.1: XP is earned only by explicit acknowledgement or a real objective.
// Opening, refreshing, switching language, navigating and reviewing never award anything.
// Runs in a fresh, isolated browser context (empty IndexedDB and localStorage).
const XP = { step: 5, assisted: 2, quiz: 10, lesson: 20 };

export default async function xpCorrectness({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  const errors = [];
  let stage = 'start';
  page.on('pageerror', (e) => errors.push(`[${stage}] ${String(e.stack).split('\n').slice(0, 6).join(' <- ')}`));
  const check = (ok, msg) => {
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`);
    if (!ok) throw new Error(msg);
  };
  const readDoc = () =>
    page.evaluate(
      () =>
        new Promise((resolve) => {
          const open = indexedDB.open('ustaad');
          open.onsuccess = () => {
            const db = open.result;
            if (!db.objectStoreNames.contains('progress')) return resolve(null);
            const get = db.transaction('progress').objectStore('progress').get('me');
            get.onsuccess = () => resolve(get.result ?? null);
            get.onerror = () => resolve(null);
          };
          open.onerror = () => resolve(null);
        }),
    );
  const xpOf = (doc) => {
    if (!doc) return 0;
    const seen = new Set();
    let total = 0;
    for (const e of doc.events ?? []) {
      const id = `${e.k}:${e.key}`;
      if (seen.has(id)) continue;
      seen.add(id);
      total += e.k === 'step' ? (e.assisted ? XP.assisted : XP.step) : e.k === 'quiz' ? XP.quiz : XP.lesson;
    }
    return total;
  };
  const settle = () => page.waitForTimeout(1200); // let any (wrongly) pending save land
  const stepCard = () => page.locator('.ustaad-step-card').first();

  async function openTopic() {
    await page.goto(`${config.baseUrl}/learn/l1`, { waitUntil: 'load' });
    await stepCard().waitFor({ timeout: 60000 });
  }

  await openTopic();
  await settle();
  check(xpOf(await readDoc()) === 0, 'opening topic 1 awards 0 XP');

  await page.reload({ waitUntil: 'load' });
  await stepCard().waitFor({ timeout: 60000 });
  await settle();
  check(xpOf(await readDoc()) === 0, 'refreshing awards 0 XP');

  // Language switch through the workspace top bar (the tutor panel has no language buttons any more).
  await page.getByRole('button', { name: /^Language/ }).first().click();
  await page.getByRole('menuitemradio', { name: '\u0939\u093f\u0902\u0926\u0940' }).click();
  await settle();
  check(xpOf(await readDoc()) === 0, 'switching language awards 0 XP');
  // Back to English so the label checks below read English text.
  await page.getByRole('button', { name: /^(Language|भाषा)/ }).first().click();
  await page.getByRole('menuitemradio', { name: 'English' }).click();
  await settle();

  // Navigate with Preview / Previous: nothing is awarded and step 2 is not complete.
  const countText = async () => (await page.locator('.ustaad-step-count').first().innerText()).trim();
  const before = await countText();
  await page.getByTestId('next-step').click();
  await page.waitForFunction((b) => document.querySelector('.ustaad-step-count')?.textContent?.trim() !== b, before);
  check((await page.getByTestId('got-it').count()) === 1, 'step 2 still asks for "Got it" after previewing it');
  await page.getByTestId('prev-step').click();
  await settle();
  check(xpOf(await readDoc()) === 0, 'Next/Previous navigation awards 0 XP');
  check((await page.getByTestId('next-step').innerText()).includes('Preview'), 'Next on an unfinished step reads "Preview next step"');

  // Explicit acknowledgement of step 1: exactly one step, 5 XP. Two rapid clicks award once.
  const gotIt = page.getByTestId('got-it');
  // Two clicks in the same task, before React re-renders: the second must be a no-op.
  await gotIt.evaluate((el) => { el.click(); el.click(); });
  await page.waitForFunction(() => !document.querySelector('[data-testid="got-it"]'), null, { timeout: 10000 });
  await settle();
  let doc = await readDoc();
  check(xpOf(doc) === 5, `"Got it" on step 1 awards exactly 5 XP (got ${xpOf(doc)})`);
  check((doc.events ?? []).filter((e) => e.k === 'step').length === 1, 'exactly one step event recorded');

  // Refresh: still 5 XP, step 1 still marked done (no second "Got it").
  await page.reload({ waitUntil: 'load' });
  await stepCard().waitFor({ timeout: 60000 });
  await settle();
  check(xpOf(await readDoc()) === 5, 'refresh keeps XP at 5');

  // Reopening a topic where step 1 is already done never changes XP; it shows Next, not Got it.
  await openTopic();
  await settle();
  check(xpOf(await readDoc()) === 5, 'reopening the topic keeps XP at 5');

  // Finishing by clicking through must not complete the topic.
  const dots = page.locator('.u-tutor__stepdot');
  const n = await dots.count();
  await dots.nth(n - 1).click();
  await page.getByTestId('next-step').click().catch(() => {});
  await settle();
  doc = await readDoc();
  check(!(doc.events ?? []).some((e) => e.k === 'lesson'), 'clicking through to the end does not complete the topic');
  check(xpOf(doc) === 5, 'clicking through to the end awards nothing');

  check(errors.length === 0, `no page errors (${errors.slice(0, 2).join(' | ')})`);
  await ctx.close();
  await browser.close();
}



