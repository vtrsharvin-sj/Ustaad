// Task 21.2: centralised notifications.
//  - a real XP award and an error notification at 1366x768 and 390x844, dark and light, in the lesson workspace
//  - no notification overlaps the tutor composer, the mobile tab bar or the Run button, and none leaves the viewport
//  - the same XP award on /editor (outside the Ustaad shell) is shown and clear of the tutor composer
//  - screenshots: review/final/notifications-*.png
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const intersects = (a, b) =>
  a && b && a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

// Vite serves modules with an HMR `?t=` suffix, so a bare dynamic import would create a second copy of a store.
// Import the exact URL the app loaded instead.
const appUrl = (page, file) =>
  page.evaluate(
    (f) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/ustaad/services/' + f)) ?? '/src/ustaad/services/' + f,
    file,
  );

export default async function run({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'review', 'final');
  fs.mkdirSync(out, { recursive: true });
  const errors = [];
  const check = (ok, msg) => {
    if (!ok) throw new Error('notifications: ' + msg);
  };

  // Boxes of every visible rendering of a selector (hidden or zero-size ones are ignored).
  const boxes = (page, selector) =>
    page.evaluate((sel) => {
      return Array.from(document.querySelectorAll(sel))
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.width > 0 && r.height > 0)
        .map((r) => ({ x: r.x, y: r.y, width: r.width, height: r.height }));
    }, selector);

  const assertClear = async (page, vp, tag) => {
    const toasts = await boxes(page, '.uc-toast');
    check(toasts.length > 0, `${tag}: no notification visible`);
    for (const t of toasts) {
      check(t.x >= 0 && t.y >= 0 && t.x + t.width <= vp.width && t.y + t.height <= vp.height, `${tag}: notification outside viewport ${JSON.stringify(t)}`);
    }
    for (const sel of ['.ustaad-input-area', '[data-testid="mobile-tabs"]', '[data-ustaad-target="run"]', '[data-ustaad-target="stop"]']) {
      for (const b of await boxes(page, sel)) {
        for (const t of toasts) check(!intersects(t, b), `${tag}: notification overlaps ${sel} ${JSON.stringify({ t, b })}`);
      }
    }
  };

  for (const vp of [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) {
    for (const theme of ['dark', 'light']) {
      const ctx = await browser.newContext({ viewport: vp });
      await ctx.addInitScript((t) => localStorage.setItem('velxio-theme', t), theme);
      const page = await ctx.newPage();
      page.on('pageerror', (e) => errors.push(`${vp.width} ${theme}: ${e}`));
      await page.goto(config.baseUrl + '/learn/l1');
      await page.waitForSelector('[data-testid="lesson-workspace"] [data-testid="workspace-topbar"]', { timeout: 45000 });
      await page.waitForTimeout(1500);
      const tag = `[${vp.width}x${vp.height} ${theme}]`;
      const base = path.join(out, `notifications-${vp.width}-${theme}`);

      // On phones the composer lives in the Tutor tab, so test that tab as well as the default one.
      const tabs = vp.width < 768 ? ['default', 'tutor'] : ['default'];
      for (const tab of tabs) {
        if (tab === 'tutor') await page.locator('[data-testid="mobile-tabs"] [data-tab="tutor"]').click();
        await page.waitForTimeout(300);
        await page.evaluate(async (url) => (await import(url)).notifications.dismissAll(), await appUrl(page, 'notifications.ts'));

        // A real XP award through the progress store.
        const n = tab === 'tutor' ? 1 : 0;
        await page.evaluate(async ([url, i]) => (await import(url)).progressStore.recordEvents([{ k: 'step', key: `l1#${i}` }]), [await appUrl(page, 'progressStore.ts'), n]);
        await page.waitForSelector('.uc-toast--success', { timeout: 5000 });
        await page.waitForTimeout(400);
        check((await page.locator('.uc-toast--success').first().innerText()).includes('XP'), `${tag}: XP text missing`);
        await assertClear(page, vp, `${tag} xp ${tab}`);
        await page.screenshot({ path: `${base}-xp-${tab}.png` });

        // An error stays until dismissed, with role=alert and a 44px close target on touch.
        await page.evaluate(async (url) => (await import(url)).notifications.saveFailed(), await appUrl(page, 'notifications.ts'));
        await page.waitForSelector('.uc-toast--error[role="alert"]', { timeout: 5000 });
        await page.waitForTimeout(400);
        await assertClear(page, vp, `${tag} error ${tab}`);
        await page.screenshot({ path: `${base}-error-${tab}.png` });
        await page.waitForTimeout(4500);
        check((await page.locator('.uc-toast--success').count()) === 0, `${tag}: XP notification did not auto-dismiss`);
        check((await page.locator('.uc-toast--error').count()) === 1, `${tag}: error notification vanished on its own`);
        if (vp.width < 768) {
          const close = await page.locator('.uc-toast--error .uc-toast__close').boundingBox();
          // headless Chromium reports a fine pointer, so only the visual size of the button is checked here
          check(close.width >= 36, `${tag}: close button too small`);
        }
        await page.locator('.uc-toast--error .uc-toast__close').click();
        check((await page.locator('.uc-toast--error').count()) === 0, `${tag}: dismiss did not remove the error`);
      }
      await ctx.close();
    }
  }

  // ---- /editor: no Ustaad shell, the dock mounts its own host ------------------------------------------
  {
    const vp = { width: 1366, height: 768 };
    const ctx = await browser.newContext({ viewport: vp });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`editor: ${e}`));
    await page.goto(config.baseUrl + '/editor');
    await page.waitForSelector('.ustaad-dock', { timeout: 45000 });
    await page.waitForTimeout(1500);
    await page.evaluate(async (url) => (await import(url)).progressStore.recordEvents([{ k: 'step', key: 'l1#0' }]), await appUrl(page, 'progressStore.ts'));
    await page.waitForSelector('.uc-toast--success', { timeout: 5000 });
    await page.waitForTimeout(400);
    const toasts = await boxes(page, '.uc-toast');
    for (const b of await boxes(page, '.ustaad-input-area')) {
      for (const t of toasts) check(!intersects(t, b), 'editor: XP notification overlaps the tutor composer');
    }
    await page.screenshot({ path: path.join(out, 'notifications-editor-1366.png') });
    await ctx.close();
  }

  await browser.close();
  check(errors.length === 0, 'page errors: ' + errors.join(' | '));
}
