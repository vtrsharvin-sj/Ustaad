// Task 7.3: workspace header screenshots and overflow checks at three viewports, both themes, en and ta.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export default async function run({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'review', 'phase3');
  fs.mkdirSync(out, { recursive: true });
  const errors = [];
  const check = (ok, msg) => {
    if (!ok) throw new Error('topbar: ' + msg);
  };
  const viewports = [{ w: 1366, h: 768 }, { w: 1280, h: 720 }, { w: 390, h: 844 }];
  for (const vp of viewports) {
    for (const theme of ['dark', 'light']) {
      for (const lang of ['en-IN', 'ta-IN']) {
        const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h } });
        await ctx.addInitScript(([t, l]) => {
          localStorage.setItem('velxio-theme', t);
          localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: l }));
        }, [theme, lang]);
        const page = await ctx.newPage();
        page.on('pageerror', (e) => errors.push(String(e)));
        // l2 step 2 (index 1) is a wire step; l12 is a longer title in Module 2.
        await page.goto(config.baseUrl + '/ustaad-dev/workspace?mode=beginner&lesson=l12&step=1');
        await page.waitForSelector('[data-testid="workspace-topbar"]', { timeout: 30000 });
        await page.waitForTimeout(1200);
        const bar = page.locator('[data-testid="workspace-topbar"]');
        const m = await bar.evaluate((el) => {
          const row = el.querySelector('.u-ws__row');
          const kids = [...row.children].filter((c) => c.checkVisibility());
          const rr = row.getBoundingClientRect();
          return {
            rowH: rr.height,
            barH: el.getBoundingClientRect().height,
            rowScroll: row.scrollWidth - row.clientWidth,
            docScroll: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            outside: kids.filter((c) => c.getBoundingClientRect().right > innerWidth + 0.5).length,
            title: el.querySelector('.u-crumb__title')?.textContent,
            titleClipped: (() => { const t = el.querySelector('.u-crumb__title'); return t ? t.scrollWidth > t.clientWidth : false; })(),
          };
        });
        check(m.rowH >= 56 && m.rowH <= 110, // one row, or two when the tutor is wide (controls wrap instead of overlapping)
           `${vp.w} ${theme} ${lang}: row height ${m.rowH}`);
        check(m.rowScroll <= 0 && m.docScroll <= 0 && m.outside === 0, `${vp.w} ${theme} ${lang}: overflow ${JSON.stringify(m)}`);
        await page.screenshot({ path: path.join(out, `topbar-${vp.w}-${theme}-${lang}.png`), clip: { x: 0, y: 0, width: vp.w, height: 140 } });
        // Help dialog at one config for review.
        if (vp.w === 1366 && theme === 'dark' && lang === 'en-IN') {
          await page.getByRole('button', { name: 'Help' }).click();
          await page.waitForSelector('[role="dialog"]');
          await page.screenshot({ path: path.join(out, 'topbar-help-dialog.png') });
          await page.keyboard.press('Escape');
          await page.getByRole('button', { name: 'Workspace settings' }).click();
          await page.waitForTimeout(300);
          await page.screenshot({ path: path.join(out, 'topbar-settings-menu.png'), clip: { x: 0, y: 0, width: vp.w, height: 260 } });
        }
        await ctx.close();
      }
    }
  }
  await browser.close();
  check(errors.length === 0, 'page errors: ' + errors.join(' | '));
  console.log('topbar OK');
}
