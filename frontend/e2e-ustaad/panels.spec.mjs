// Task 7.4: resizable/collapsible workspace panels in the dev harness.
// Drag and keyboard resize of the tutor splitter, persistence across reload, collapse controls,
// screenshots at 1366x768 in dark and light, zero page errors.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export default async function run({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'review', 'phase3');
  fs.mkdirSync(out, { recursive: true });
  const errors = [];
  const check = (ok, msg) => {
    if (!ok) throw new Error('panels: ' + msg);
  };
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('panels-init')) {
      sessionStorage.setItem('panels-init', '1');
      localStorage.setItem('velxio-theme', 'dark');
    }
  });
  const url = config.baseUrl + '/ustaad-dev/workspace?mode=beginner';
  const sep = page.locator('.uws-split');
  const tutor = page.locator('#uws-tutor');
  const width = async () => Math.round((await tutor.boundingBox()).width);
  const open = async () => {
    await page.goto(url);
    await page.waitForSelector('.uws-split', { timeout: 30000 });
    await page.waitForTimeout(1500);
  };
  await open();
  check((await page.locator('.ustaad-dock').count()) === 0, 'old fixed dock present on workspace route');
  check((await sep.getAttribute('role')) === 'separator', 'no separator role');
  check((await sep.getAttribute('aria-orientation')) === 'vertical', 'orientation');
  const w0 = await width();
  check(w0 === 380, `default tutor width ${w0}`);

  // Pointer drag: move the divider 100px to the left -> tutor grows by 100.
  const box = await sep.boundingBox();
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + 0.5, y);
  await page.mouse.down();
  await page.mouse.move(box.x - 50, y, { steps: 5 });
  await page.mouse.move(box.x - 100, y, { steps: 5 });
  await page.mouse.up();
  const w1 = await width();
  check(Math.abs(w1 - 480) <= 2, `drag width ${w1}`);

  // Keyboard: ArrowLeft grows 16px, ArrowRight shrinks, Home/End hit the bounds, dblclick resets.
  await sep.focus();
  await page.keyboard.press('ArrowLeft');
  check((await width()) === w1 + 16, 'ArrowLeft');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  check((await width()) === w1 - 16, 'ArrowRight');
  await page.keyboard.press('Home');
  check((await width()) === 280, 'Home');
  check((await sep.getAttribute('aria-valuenow')) === '280', 'valuenow after Home');
  await page.keyboard.press('End');
  const wEnd = await width();
  check(wEnd > 480 && wEnd <= 640, `End width ${wEnd}`);
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowLeft');
  const keptWidth = await width();
  check(keptWidth === 296, `kept width ${keptWidth}`);

  // Reload keeps the size.
  await open();
  check((await width()) === keptWidth, 'tutor width lost on reload');

  // Editor/canvas divider (inside EditorPage) is keyboard resizable.
  const ec = page.locator('[data-testid="editor-canvas-separator"]');
  if (await ec.count()) {
    const before = Number(await ec.getAttribute('aria-valuenow'));
    await ec.focus();
    await page.keyboard.press('ArrowRight');
    const after = Number(await ec.getAttribute('aria-valuenow'));
    check(after > before, `editor separator ${before} -> ${after}`);
  } else {
    // In beginner mode the editor starts visible only when the layout shows both panes.
    console.log('panels: editor/canvas separator not rendered (editor hidden)');
  }

  // Collapse controls toggle the store; the editor pane follows.
  const editorBtn = page.locator('[data-panel="editor"]');
  const explorerBtn = page.locator('[data-panel="explorer"]');
  const consoleBtn = page.locator('[data-panel="console"]');
  check((await editorBtn.getAttribute('aria-pressed')) === 'true', 'editor should start shown');
  await editorBtn.click();
  check((await editorBtn.getAttribute('aria-pressed')) === 'false', 'editor collapse');
  check(!(await page.locator('.editor-panel').isVisible()), 'editor pane still visible');
  check(await explorerBtn.isDisabled(), 'explorer should be disabled while the editor is collapsed');
  await editorBtn.click();
  check(await page.locator('.editor-panel').isVisible(), 'editor pane not restored');
  await consoleBtn.click();
  check((await consoleBtn.getAttribute('aria-pressed')) === 'true', 'console open');
  await consoleBtn.click();
  await explorerBtn.click();
  check((await explorerBtn.getAttribute('aria-pressed')) === 'false', 'explorer collapse');
  await explorerBtn.click();

  // Step defaults: explain hides the editor, code shows it; a manual choice then sticks.
  await page.evaluate(() => localStorage.removeItem('ustaad-prefs-v1'));
  await page.goto(config.baseUrl + '/ustaad-dev/workspace?mode=beginner&stepType=explain');
  await page.waitForSelector('.uws-split', { timeout: 30000 });
  await page.waitForTimeout(1000);
  check((await page.locator('[data-panel="editor"]').getAttribute('aria-pressed')) === 'false', 'explain should hide the editor');
  await page.goto(config.baseUrl + '/ustaad-dev/workspace?mode=beginner&stepType=run');
  await page.waitForSelector('.uws-split', { timeout: 30000 });
  await page.waitForTimeout(1000);
  check((await page.locator('[data-panel="editor"]').getAttribute('aria-pressed')) === 'true', 'run should show the editor');
  check((await page.locator('[data-panel="console"]').getAttribute('aria-pressed')) === 'true', 'run should open the console');

  // Screenshots, dark and light, with a mid-size tutor.
  await page.evaluate(() => localStorage.removeItem('ustaad-prefs-v1'));
  for (const theme of ['dark', 'light']) {
    await page.evaluate((t) => localStorage.setItem('velxio-theme', t), theme);
    await page.goto(config.baseUrl + '/ustaad-dev/workspace?mode=beginner&stepType=code');
    await page.waitForSelector('.uws-split', { timeout: 30000 });
    await page.waitForTimeout(2000);
    await page.screenshot({ path: path.join(out, `panels-${theme}.png`) });
  }
  // Tablet widths: no horizontal overflow.
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.waitForTimeout(500);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  check(!overflow, 'horizontal overflow at 768');

  check(errors.length === 0, 'page errors: ' + errors.join(' | '));
  await browser.close();
}

