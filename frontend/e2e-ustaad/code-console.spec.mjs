// Task 7.10: code editor and console presentation in Ustaad workspaces.
//  - Ustaad Monaco theme + JetBrains Mono 13/20 in /learn, key-line highlights only on code steps
//  - a compile error opens the console dock and shows the error
//  - screenshots (dark and light) -> review/phase3/code-console-*.png
//  - /editor keeps Velxio's own Monaco theme and font
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const CODE_STEP = 2; // l4: explain, wire, code, run, quiz
export default async function run({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'review', 'phase3');
  fs.mkdirSync(out, { recursive: true });
  const errors = [];
  const check = (ok, msg) => {
    if (!ok) throw new Error('code-console: ' + msg);
  };
  const editorStyle = (page) =>
    page.evaluate(() => {
      const bg = document.querySelector('.monaco-editor-background');
      const line = document.querySelector('.view-line');
      return {
        bg: bg ? getComputedStyle(bg).backgroundColor : null,
        font: line ? getComputedStyle(line).fontFamily : null,
        size: line ? getComputedStyle(line).fontSize : null,
        lh: document.querySelector('.view-lines') ? getComputedStyle(document.querySelector('.view-line')).lineHeight : null,
      };
    });
  const open = async (page, url) => {
    await page.goto(config.baseUrl + url);
    await page.waitForSelector('.monaco-editor .view-line', { state: 'attached', timeout: 60000 });
    await page.waitForTimeout(1500);
  };

  for (const theme of ['dark', 'light']) {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    await ctx.addInitScript((t) => {
      localStorage.setItem('velxio-theme', t);
      // start every run with the console closed
      const k = 'ustaad-prefs-v1';
      try {
        const p = JSON.parse(localStorage.getItem(k) || '{}');
        p.panelSizes = { ...(p.panelSizes || {}), consoleOpen: 0 };
        localStorage.setItem(k, JSON.stringify(p));
      } catch {}
    }, theme);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`${theme}: ${e}`));

    // Run step (editor may be hidden but is mounted): no key-line highlight.
    await open(page, '/learn/l4?step=3');
    check((await page.locator('.monaco-editor .u-key-line').count()) === 0, 'key lines shown on a non-code step');

    // Code step: theme, font and key lines.
    await open(page, `/learn/l4?step=${CODE_STEP}`);
    const s = await editorStyle(page);
    const expectedBg = theme === 'dark' ? 'rgb(11, 16, 32)' : 'rgb(247, 249, 252)';
    check(s.bg === expectedBg, `${theme} editor bg ${s.bg} != ${expectedBg}`);
    check(/Ustaad Mono/.test(s.font ?? ''), `font ${s.font}`);
    check(s.size === '13px' && s.lh === '20px', `size/line-height ${s.size}/${s.lh}`);
    check((await page.locator('.monaco-editor .u-key-line').count()) > 0, 'no key lines on the code step');
    check((await page.locator('[data-testid="console-dock"]').count()) === 0, 'console open before any error');
    await page.screenshot({ path: path.join(out, `code-console-${theme}-code.png`) });

    // Force a compile error: break the sketch, then Run.
    await page.locator('.monaco-editor .view-lines').first().click();
    await page.keyboard.press('Control+End');
    await page.keyboard.type('\nthis is not valid c++ @@;\n');
    await page.waitForTimeout(300);
    const run = page.locator('[data-ustaad-target="run"]:visible, button[aria-label*="Run" i]:visible').first();
    await run.click();
    await page.waitForSelector('[data-testid="console-dock"]', { timeout: 90000 });
    const dock = page.locator('[data-testid="console-dock"]');
    await page.waitForFunction(
      () => !!document.querySelector('[data-testid="console-dock"] .u-dock__badge'),
      null,
      { timeout: 90000 },
    );
    check(/Output/.test(await dock.innerText()), 'dock label Output missing');
    check((await dock.locator('.u-dock__badge').count()) === 1, 'error badge missing: ' + (await dock.innerText()).slice(0, 600));
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(out, `code-console-${theme}-error.png`) });

    // Collapse closes it; the serial tab toggles Velxio's serial panel.
    await page.locator('[data-testid="dock-serial"]').click();
    check((await page.locator('[data-testid="serial-panel"]').count()) === 1, 'serial tab did not open the serial panel');
    await page.locator('[data-testid="dock-serial"]').click();
    await page.locator('[data-testid="dock-collapse"]').click();
    check((await page.locator('[data-testid="console-dock"]').count()) === 0, 'collapse did not close the dock');
    await ctx.close();
  }

  // /editor is unchanged: Velxio theme and font, no dock.
  for (const [theme, bg] of [['dark', 'rgb(30, 30, 30)'], ['light', 'rgb(255, 255, 255)']]) {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    await ctx.addInitScript((t) => localStorage.setItem('velxio-theme', t), theme);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`editor ${theme}: ${e}`));
    await open(page, '/editor');
    const s = await editorStyle(page);
    check(s.bg === bg, `/editor ${theme} bg ${s.bg} != ${bg}`);
    check(!/Ustaad Mono/.test(s.font ?? ''), '/editor uses the Ustaad font');
    check((await page.locator('.monaco-editor .u-key-line').count()) === 0, '/editor has key lines');
    check((await page.locator('[data-testid="console-dock"]').count()) === 0, '/editor shows the dock');
    await ctx.close();
  }

  await browser.close();
  check(errors.length === 0, 'page errors: ' + errors.join(' | '));
  console.log('code-console OK');
}
