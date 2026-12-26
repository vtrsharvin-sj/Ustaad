// Task 7.5: beginner toolbar, advanced controls absent from the tab order, next-action highlight.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const FORBIDDEN = /oscilloscope|logic analyzer|library|add component|\bboard\b|import|export|open project|save project|new workspace|new file|new folder|rename/i;

export default async function run({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'review', 'phase3');
  fs.mkdirSync(out, { recursive: true });
  const errors = [];
  const check = (ok, msg) => {
    if (!ok) throw new Error('beginner-toolbar: ' + msg);
  };
  for (const vp of [{ w: 1366, h: 768 }, { w: 390, h: 844 }]) {
    for (const theme of ['dark', 'light']) {
      const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h } });
      await ctx.addInitScript((t) => localStorage.setItem('velxio-theme', t), theme);
      const page = await ctx.newPage();
      page.on('pageerror', (e) => errors.push(String(e)));
      await page.goto(config.baseUrl + '/ustaad-dev/workspace?mode=beginner&focus=run');
      await page.waitForSelector('.app[data-workspace-mode="beginner"]', { timeout: 30000 });
      await page.waitForSelector('[data-ustaad-beginner-toolbar]', { timeout: 15000 });
      await page.waitForTimeout(1500);

      // Every tabbable element that is shown, outside inert/hidden subtrees.
      const tabbable = await page.evaluate(() =>
        [...document.querySelectorAll('a[href],button,input,select,textarea,[tabindex],summary')]
          .filter((e) => !e.disabled && e.tabIndex >= 0 && !e.closest('[inert],[hidden]') && e.checkVisibility({ visibilityProperty: true }))
          .map((e) => (e.getAttribute('aria-label') || e.getAttribute('title') || e.textContent || '').trim().replace(/\s+/g, ' ')),
      );
      const bad = tabbable.filter((l) => FORBIDDEN.test(l));
      check(bad.length === 0, `${vp.w} ${theme}: forbidden controls tabbable: ${bad.join(' | ')}`);

      // Real keyboard walk: Tab through the page (Monaco keeps focus once reached) and check labels.
      const walked = [];
      for (let i = 0; i < 25; i++) {
        await page.keyboard.press('Tab');
        walked.push(
          await page.evaluate(() => {
            const e = document.activeElement;
            return e ? (e.getAttribute('aria-label') || e.getAttribute('title') || e.textContent || '').trim().replace(/\s+/g, ' ') : '';
          }),
        );
      }
      const walkBad = walked.filter((l) => FORBIDDEN.test(l));
      check(walkBad.length === 0, `${vp.w} ${theme}: Tab reached ${walkBad.join(' | ')}`);

      for (const label of ['Run', 'Fit to screen', 'Serial monitor']) {
        check(tabbable.some((l) => l.includes(label)), `${vp.w} ${theme}: toolbar control "${label}" not tabbable`);
      }

      // Highlight ring: present, around the visible Run button, and not blocking pointer events.
      const hl = page.locator('[data-ustaad-highlight="run"]');
      await hl.waitFor({ timeout: 5000 });
      const pe = await hl.evaluate((e) => getComputedStyle(e).pointerEvents);
      check(pe === 'none', 'highlight blocks pointer events');
      const [hb, rb] = await Promise.all([
        hl.boundingBox(),
        // The ring marks the first visible Run: the workspace top bar's (the one primary Run).
        page.locator('[data-testid="workspace-topbar"] [data-ustaad-target="run"]').boundingBox(),
      ]);
      check(Math.abs(hb.x - (rb.x - 3)) <= 2 && Math.abs(hb.y - (rb.y - 3)) <= 2, 'ring is not around Run');
      // Clicking Run through the ring location still reaches the button (ring does not intercept).
      const top = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('[data-ustaad-target]')?.getAttribute('data-ustaad-target'), [rb.x + rb.width / 2, rb.y + rb.height / 2]);
      check(top === 'run', 'Run button is covered, got ' + top);

      await page.screenshot({ path: path.join(out, `beginner-toolbar-${vp.w}-${theme}.png`) });
      await ctx.close();
    }
  }
  await browser.close();
  check(errors.length === 0, 'page errors: ' + errors.join(' | '));
  console.log('beginner-toolbar OK');
}
