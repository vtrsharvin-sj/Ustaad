// Task 15.1: My Projects. Fresh browser context (empty IndexedDB): create, rename, duplicate,
// search, delete with confirmation, reload persistence, plus screenshots for review.
// Screenshots: review/final/projects-*.png
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const LANGS = { en: 'en-IN', ta: 'ta-IN', hi: 'hi-IN' };

export default async function projects({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'review', 'final');
  fs.mkdirSync(out, { recursive: true });
  const errors = [];
  const check = (ok, msg) => {
    console.log(`${ok ? 'ok  ' : 'FAIL'} projects: ${msg}`);
    if (!ok) throw new Error('projects: ' + msg);
  };

  // ---- Functional journey (English, desktop) ----
  {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    await ctx.addInitScript(() => {
      localStorage.setItem('velxio-theme', 'dark');
      localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: 'en-IN' }));
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`[journey] ${e}`));
    const names = () => page.locator('.u-pcard__name').allTextContents();
    const gotoList = async () => {
      await page.goto(`${config.baseUrl}/projects`);
      await page.waitForSelector('.u-projects__title', { timeout: 20000 });
      await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 20000 });
    };

    await gotoList();
    check((await page.getByText('No projects yet').count()) >= 1, 'empty state on a fresh profile');
    await page.screenshot({ path: path.join(out, 'projects-empty-1366-dark-en.png'), fullPage: true });

    // Create -> lands on /projects/<id>
    await page.getByRole('button', { name: 'Create your first project' }).click();
    await page.waitForURL(/\/projects\/[^/]+$/, { timeout: 20000 });
    const id = page.url().split('/').pop();
    await page.waitForTimeout(1500);
    await gotoList();
    check((await names()).join() === 'Untitled project', 'created project listed');

    // Rename with validation
    await page.getByRole('button', { name: 'Actions for Untitled project' }).click();
    await page.getByRole('menuitem', { name: 'Rename' }).click();
    const input = page.getByRole('dialog').getByLabel('Project name');
    check(await input.evaluate((el) => el === document.activeElement), 'rename field is focused');
    await input.fill('');
    check((await page.getByRole('dialog').getByRole('alert').textContent()).includes('Enter a name'), 'empty name rejected');
    await input.fill('Blink LED');
    await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    check((await names()).join() === 'Blink LED', 'renamed');

    // Duplicate
    await page.getByRole('button', { name: 'Actions for Blink LED' }).click();
    await page.getByRole('menuitem', { name: 'Duplicate' }).click();
    await page.waitForFunction(() => document.querySelectorAll('.u-pcard').length === 2);
    check((await names()).sort().join('|') === 'Blink LED|Blink LED copy', 'duplicated with " copy" suffix');
    // A name already used is rejected.
    await page.getByRole('button', { name: 'Actions for Blink LED copy' }).click();
    await page.getByRole('menuitem', { name: 'Rename' }).click();
    await page.getByRole('dialog').getByLabel('Project name').fill('blink led');
    check((await page.getByRole('dialog').getByRole('alert').textContent()).includes('already has this name'), 'duplicate name rejected');
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    check(await page.getByRole('button', { name: 'Actions for Blink LED copy' }).evaluate((el) => el === document.activeElement), 'focus returns to the menu button after Escape');
    await page.screenshot({ path: path.join(out, 'projects-list-1366-dark-en.png'), fullPage: true });

    // Search
    await page.getByLabel('Search projects').fill('COPY');
    check((await names()).join() === 'Blink LED copy', 'search is case-insensitive');
    check((await page.locator('.u-projects__count').textContent()) === 'Showing 1 of 2', 'filtered count');
    await page.getByLabel('Search projects').fill('nothing');
    check((await page.getByText('No projects match').count()) === 1, 'no-match state');
    await page.getByRole('button', { name: 'Clear filters' }).click();
    check((await names()).length === 2, 'filters cleared');

    // Reload persists
    await gotoList();
    check((await names()).length === 2, 'persists after reload');

    // Delete needs confirmation
    await page.getByRole('button', { name: 'Actions for Blink LED copy' }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    const dlg = page.getByRole('dialog');
    check((await dlg.textContent()).includes('\u201cBlink LED copy\u201d'), 'confirmation names the project');
    await dlg.getByRole('button', { name: 'Cancel' }).click();
    check((await names()).length === 2, 'cancel keeps the project');
    await page.getByRole('button', { name: 'Actions for Blink LED copy' }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete project' }).click();
    await page.waitForFunction(() => document.querySelectorAll('.u-pcard').length === 1);
    check(await page.locator('.u-projects__title').evaluate((el) => el === document.activeElement), 'focus moves to the page heading after delete');
    await gotoList();
    check((await names()).join() === 'Blink LED', 'delete persists after reload');

    // Dashboard card links to the project
    await page.goto(`${config.baseUrl}/`);
    await page.waitForTimeout(1500);
    if (!page.url().includes('onboarding')) {
      const href = await page.locator('a.u-recent__card').first().getAttribute('href');
      check(href === `/projects/${id}`, 'dashboard recent card links to /projects/<id>');
    }
    await ctx.close();
  }

  // ---- Screenshots: populated list, dark/light, en/ta/hi, 1366 and 390 ----
  const combos = [
    { vp: { width: 1366, height: 768 }, theme: 'dark', lang: 'en' },
    { vp: { width: 1366, height: 768 }, theme: 'light', lang: 'en' },
    { vp: { width: 1366, height: 768 }, theme: 'dark', lang: 'ta' },
    { vp: { width: 1366, height: 768 }, theme: 'dark', lang: 'hi' },
    { vp: { width: 390, height: 844 }, theme: 'dark', lang: 'en' },
    { vp: { width: 390, height: 844 }, theme: 'light', lang: 'ta' },
    { vp: { width: 390, height: 844 }, theme: 'dark', lang: 'hi' },
  ];
  for (const { vp, theme, lang } of combos) {
    const tag = `[${vp.width} ${theme} ${lang}]`;
    const ctx = await browser.newContext({ viewport: vp });
    await ctx.addInitScript(([t, l]) => {
      localStorage.setItem('velxio-theme', t);
      localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: l }));
    }, [theme, LANGS[lang]]);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`${tag}: ${e}`));
    await page.goto(`${config.baseUrl}/projects`);
    await page.waitForSelector('.u-projects__title', { timeout: 20000 });
    // Real projects written straight into the app's own IndexedDB store.
    await page.evaluate(async () => {
      const now = Date.now();
      const mk = (id, name, board, agoMin) => ({
        id, name, board,
        createdAt: new Date(now - agoMin * 60000 - 1000).toISOString(),
        updatedAt: new Date(now - agoMin * 60000).toISOString(),
        payload: { files: {}, components: [], wires: [], boards: [{ id: board, boardKind: board, x: 50, y: 50 }] },
      });
      const docs = [
        mk('s1', 'Blink LED', 'arduino-uno', 5),
        mk('s2', 'Traffic light controller with a very long descriptive name', 'arduino-uno', 180),
        mk('s3', 'Temperature monitor', 'arduino-mega', 3000),
        mk('s4', 'Buzzer alarm', 'esp32', 9000),
      ];
      await new Promise((resolve, reject) => {
        const open = indexedDB.open('ustaad');
        open.onsuccess = () => {
          const tx = open.result.transaction('projects', 'readwrite');
          docs.forEach((d) => tx.objectStore('projects').put(d, d.id));
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        };
        open.onerror = () => reject(open.error);
      });
    });
    await page.reload();
    await page.waitForSelector('.u-pcard', { timeout: 20000 });
    await page.waitForTimeout(400);
    check((await page.locator('.u-pcard').count()) === 4, `${tag} four cards`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(overflow <= 0, `${tag} no horizontal overflow (${overflow})`);
    // 44px touch targets for the menu buttons
    const small = await page.evaluate(() =>
      [...document.querySelectorAll('.u-pcard__menu')].filter((b) => b.getBoundingClientRect().height < 44 || b.getBoundingClientRect().width < 44).length,
    );
    check(small === 0, `${tag} menu buttons are at least 44px`);
    await page.screenshot({ path: path.join(out, `projects-${vp.width}-${theme}-${lang}.png`), fullPage: true });
    if (vp.width === 1366 && theme === 'dark' && lang === 'en') {
      await page.getByRole('button', { name: 'Actions for Blink LED' }).click();
      await page.screenshot({ path: path.join(out, 'projects-menu-1366-dark-en.png') });
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Actions for Blink LED' }).click();
      await page.getByRole('menuitem', { name: 'Delete' }).click();
      await page.getByRole('dialog').waitFor();
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(out, 'projects-delete-1366-dark-en.png') });
    }
    await ctx.close();
  }

  await browser.close();
  check(errors.length === 0, 'no page errors: ' + errors.join(' | '));
}
