// Task 13.9: topic-complete screen and module-unlocked dialog, in a real browser with a fresh profile.
//  - Topic 1 is finished through real actions only: "Got it" on the explain and inspect steps, then a correct quiz answer
//  - the screen's XP equals what the progress document gained, and module progress equals the document's count
//  - after a reload and in review, the topic shows the quiet "reviewed" summary with no XP claim
//  - with Topics 2-6 and 10 already recorded (real events through the progress store), finishing Topic 1 opens the
//    "Module 2 unlocked" dialog; Escape closes it
//  - screenshots: review/final/celebration-topic-{1366,390}-{dark,light}-{en,ta}.png (+ celebration-module-*.png)
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const appUrl = (page, file) =>
  page.evaluate(
    (f) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/ustaad/services/' + f)) ?? '/src/ustaad/services/' + f,
    file,
  );

/** XP by the documented rules, computed independently of the app's own xp(). */
const xpOf = (events) => {
  const seen = new Set();
  let total = 0;
  for (const e of events) {
    const id = `${e.k}:${e.key}`;
    if (seen.has(id)) continue;
    seen.add(id);
    total += e.k === 'step' ? (e.assisted ? 2 : 5) : e.k === 'quiz' ? 10 : 20;
  }
  return total;
};

export default async function run({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'review', 'final');
  fs.mkdirSync(out, { recursive: true });
  const errors = [];
  const check = (ok, msg) => {
    if (!ok) throw new Error('celebrations: ' + msg);
  };

  const readDoc = async (page) => {
    const url = await appUrl(page, 'progressStore.ts');
    return page.evaluate(async (u) => {
      const s = (await import(u)).progressStore;
      await s.init();
      await s.flush();
      return s.getSnapshot().doc;
    }, url);
  };

  const openTopic = async (page, vp) => {
    await page.goto(config.baseUrl + '/learn/l1');
    const topbar = '[data-testid="lesson-workspace"] [data-testid="workspace-topbar"]';
    // The first cold load of the editor chunks after a long run can outlast one wait; retry once with a reload.
    try {
      await page.waitForSelector(topbar, { timeout: 60000 });
    } catch {
      await page.reload();
      await page.waitForSelector(topbar, { timeout: 90000 });
    }
    if (vp.width < 768) await page.locator('[data-testid="mobile-tabs"] [data-tab="tutor"]').click();
    await page.waitForSelector('[data-testid="tutor-panel"]', { timeout: 30000 });
  };

  /** Acknowledge the three explain/inspect steps, answer the quiz correctly and press Finish. */
  const finishTopic = async (page) => {
    for (let i = 0; i < 3; i++) {
      await page.locator('[data-testid="got-it"]').click({ timeout: 30000 });
      await page.locator('[data-testid="next-step"]').click({ timeout: 15000 });
    }
    await page.locator('[data-testid="choice-b"]').click({ timeout: 30000 });
    await page.locator('[data-testid="check-answer"]').click({ timeout: 15000 });
    await page.waitForSelector('[data-testid="quiz-status"][data-verdict="correct"], [data-testid="quiz-status"][data-verdict="right"]', { timeout: 30000 }).catch(() => {});
    await page.locator('[data-testid="next-step"]').click({ timeout: 30000 });
    await page.waitForSelector('[data-testid="topic-done"]', { timeout: 15000 });
  };

  /** Review: walk every (already done) step to the end without answering anything. */
  const walkToEnd = async (page) => {
    for (let i = 0; i < 4; i++) await page.locator('[data-testid="next-step"]').click({ timeout: 15000 });
    await page.waitForSelector('[data-testid="topic-done"]', { timeout: 15000 });
  };

  const combos = [];
  for (const vp of [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) {
    for (const theme of ['dark', 'light']) for (const lang of ['en-IN', 'ta-IN']) combos.push({ vp, theme, lang });
  }

  for (const [n, { vp, theme, lang }] of combos.entries()) {
    const short = lang.slice(0, 2);
    const tag = `[${vp.width} ${theme} ${short}]`;
    const first = n === 0;
    const seedUnlock = n === 0 || n === 7; // a profile one topic short of unlocking Module 2
    const ctx = await browser.newContext({ viewport: vp });
    await ctx.addInitScript(([t, l]) => {
      if (sessionStorage.getItem('cel-init')) return;
      sessionStorage.setItem('cel-init', '1');
      localStorage.setItem('velxio-theme', t);
      localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: l }));
    }, [theme, lang]);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`${tag}: ${e}`));

    let seedXp = 0;
    if (seedUnlock) {
      // Real events through the real store, before the topic is opened (so they are not part of its XP tally).
      await page.goto(config.baseUrl + '/learn');
      await page.waitForSelector('main, [role="main"], body', { timeout: 30000 });
      const url = await appUrl(page, 'progressStore.ts');
      await page.evaluate(async (u) => {
        const s = (await import(u)).progressStore;
        const ev = [];
        for (const n of [2, 3, 4, 5, 6, 10]) ev.push({ k: 'step', key: `l${n}#0` }, { k: 'lesson', key: `l${n}` });
        await s.recordEvents(ev);
        await s.flush();
      }, url);
      seedXp = xpOf((await readDoc(page)).events);
    }

    await openTopic(page, vp);
    const before = (await readDoc(page)).events.length;
    check(before === (seedUnlock ? 12 : 0), `${tag}: unexpected starting events ${before}`);
    await finishTopic(page);
    await page.waitForTimeout(600); // the check draws and the bar settles; screenshots are static after this
    // The XP, achievement and unlock toasts are transient (4s); clear them so the screenshots show the screen itself.
    const clearToasts = async () => page.evaluate(async (u) => (await import(u)).notifications.dismissAll(), await appUrl(page, 'notifications.ts'));
    await clearToasts();

    const screen = page.locator('[data-testid="topic-done"]');
    check((await screen.getAttribute('data-variant')) === 'new', `${tag}: expected the new-completion variant`);
    const shownXp = Number(await page.locator('[data-testid="topic-complete-xp"]').getAttribute('data-xp'));
    const doc = await readDoc(page);
    const gained = xpOf(doc.events) - seedXp;
    check(shownXp === gained && gained === 50, `${tag}: screen shows +${shownXp} XP, document gained ${gained} (expected 50)`);
    const bar = page.locator('[data-testid="topic-complete-module"]');
    const done = Number(await bar.getAttribute('data-done'));
    const docDone = new Set(doc.events.filter((e) => e.k === 'lesson' && Number(e.key.slice(1)) <= 10).map((e) => e.key)).size;
    check(done === docDone && (await bar.getAttribute('data-total')) === '10', `${tag}: module progress ${done}/10 vs document ${docDone}`);
    check((await page.locator('[data-testid="topic-complete-next"]').textContent()).trim().length > 0, `${tag}: no next-topic line`);
    check((await page.locator('[data-testid="topic-complete-skills"] li').count()) > 0, `${tag}: no skills listed`);
    check(await page.locator('[data-testid="topic-complete-next-btn"]').isVisible(), `${tag}: Next topic button hidden`);
    // No horizontal overflow of the page.
    check(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${tag}: horizontal overflow`);

    // The module dialog opens only here, on the unlock, and Escape closes it.
    const dlg = page.locator('[data-testid="module-complete"]');
    if (seedUnlock) {
      await dlg.waitFor({ timeout: 10000 });
      check((await dlg.getAttribute('data-unlocked')) === '2', `${tag}: dialog does not name Module 2`);
      check((await page.locator('[data-testid="module-complete-objectives"] li').count()) === 4, `${tag}: objectives missing`);
      await clearToasts();
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(out, `celebration-module-${vp.width}-${theme}-${short}.png`) });
      await page.keyboard.press('Escape');
      await dlg.waitFor({ state: 'detached', timeout: 5000 });
    } else {
      check((await dlg.count()) === 0, `${tag}: module dialog opened without an unlock`);
    }
    // Scroll the screen into a stable, fully visible position for the topic screenshot.
    await screen.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(out, `celebration-topic-${vp.width}-${theme}-${short}.png`) });

    if (first) {
      // Review: the button returns to step 0, and walking back to the end shows the quiet summary, no XP, no dialog.
      const xpBefore = xpOf(doc.events);
      await page.locator('[data-testid="topic-complete-review"]').click();
      await page.waitForSelector('[data-testid="topic-done"]', { state: 'detached', timeout: 10000 });
      await walkToEnd(page);
      check((await page.locator('[data-testid="topic-done"]').getAttribute('data-variant')) === 'review', `${tag}: review did not show the review variant`);
      check((await page.locator('[data-testid="topic-complete-xp"]').count()) === 0, `${tag}: review claims XP`);
      check((await page.locator('[data-testid="module-complete"]').count()) === 0, `${tag}: review opened the module dialog`);
      await page.screenshot({ path: path.join(out, `celebration-reviewed-${vp.width}-${theme}-${short}.png`) });
      // Reload: the topic resumes, and finishing it again is a review too.
      await openTopic(page, vp);
      await page.locator('[data-testid="step-buttons"], [data-testid="tutor-panel"]').first().waitFor();
      for (let i = 0; i < 6; i++) {
        if (await page.locator('[data-testid="topic-done"]').count()) break;
        const next = page.locator('[data-testid="next-step"]');
        if (await next.count()) await next.first().click().catch(() => {});
        await page.waitForTimeout(150);
      }
      await page.waitForSelector('[data-testid="topic-done"]', { timeout: 15000 });
      check((await page.locator('[data-testid="topic-done"]').getAttribute('data-variant')) === 'review', `${tag}: after reload the topic is not a review`);
      check((await page.locator('[data-testid="topic-complete-xp"]').count()) === 0, `${tag}: reload claims XP`);
      check(xpOf((await readDoc(page)).events) === xpBefore, `${tag}: review changed XP`);
    }
    await ctx.close();
    console.log(`  ok ${tag}`);
  }
  await browser.close();
  check(errors.length === 0, 'page errors:\n' + errors.join('\n'));
}
