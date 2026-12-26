// Task 7.1: /editor unchanged (header present); beginner/advanced harness modes render without errors.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export default async function run({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'review', 'phase3');
  fs.mkdirSync(out, { recursive: true });
  const closeStarter = async () => {
    const o = page.locator('.new-project-overlay').first();
    if (await o.waitFor({ timeout: 6000 }).then(() => true, () => false)) {
      await page.keyboard.press('Escape');
      await o.waitFor({ state: 'detached', timeout: 5000 });
    }
  };
  const check = (ok, msg) => {
    if (!ok) throw new Error('workspace-modes: ' + msg);
  };
  // Velxio's own AppHeader only; the Ustaad workspace top bar is also a <header>.
  const headerCount = () => page.locator('header.app-header').count();

  await page.goto(config.baseUrl + '/editor');
  await page.waitForSelector('.app', { timeout: 30000 });
  await closeStarter();
  const velxioHeaders = await headerCount();
  check(velxioHeaders > 0, '/editor lost its header');
  check((await page.locator('[data-velxio-slot="beginner-toolbar"]').count()) === 0, 'slot in velxio mode');
  check((await page.locator('[data-ustaad-target="run"]').count()) > 0, 'run target missing');
  check((await page.locator('[data-ustaad-target="canvas"]').count()) > 0, 'canvas target missing');
  await page.screenshot({ path: path.join(out, 'editor-velxio.png') });

  for (const mode of ['beginner', 'advanced']) {
    await page.goto(config.baseUrl + '/ustaad-dev/workspace?mode=' + mode);
    await page.waitForSelector(`.app[data-workspace-mode="${mode}"]`, { timeout: 30000 });
    await page.waitForTimeout(2000);
    check((await headerCount()) === 0, mode + ' still shows the Velxio header');
    check((await page.locator('[data-testid="workspace-topbar"]').count()) === 1, mode + ' lost the Ustaad top bar');
    check((await page.locator('.new-project-overlay').count()) === 0, mode + ' opened starter dialog');
    // Velxio's own Run button (not the Ustaad top bar's): hidden in beginner, visible in advanced.
    const run = page.locator(mode === 'beginner' ? '[data-ustaad-hidden-toolbar] [data-ustaad-target="run"]' : '.ustaad-advanced-chrome [data-ustaad-target="run"]').first();
    if (mode === 'beginner') {
      check((await page.locator('[data-velxio-slot="beginner-toolbar"]').count()) === 1, 'no slot');
      check(!(await run.isVisible()), 'run visible in beginner');
    } else {
      check(await run.isVisible(), 'run hidden in advanced');
    }
    await page.screenshot({ path: path.join(out, `workspace-${mode}.png`) });
  }
  await browser.close();
  check(errors.length === 0, 'page errors: ' + errors.join(' | '));
  console.log('workspace-modes OK');
}
