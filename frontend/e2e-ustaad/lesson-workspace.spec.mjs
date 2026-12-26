// Task 7.7: lesson workspace route /learn/:lessonId.
//  - per-topic autosave: edit code in l4, leave, reopen: the edit is restored
//  - Reset topic (confirmation) restores the starter
//  - personal project records are untouched
//  - l1, l2, l44 render with zero page errors, one Run button, no raw i18n keys
//  - screenshots of explain / wire / code / run / quiz steps (1366, dark and light)
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const MARKER = '// MY OWN EDIT 7.7';

export default async function run({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'review', 'phase3');
  fs.mkdirSync(out, { recursive: true });
  const errors = [];
  const check = (ok, msg) => {
    if (!ok) throw new Error('lesson-workspace: ' + msg);
  };
  const open = async (page, url) => {
    await page.goto(config.baseUrl + url);
    await page.waitForSelector('[data-testid="lesson-workspace"] [data-testid="workspace-topbar"]', { timeout: 45000 });
    // the circuit is on the canvas once the board exists in the simulator store
    await page.waitForFunction(() => window.__velxioStores?.useSimulatorStore.getState().boards.length > 0, null, { timeout: 45000 });
    await page.waitForTimeout(1200);
  };
  const code = (page) =>
    page.evaluate(() => {
      const s = window.__velxioStores.useEditorStore.getState();
      return s.files.map((f) => f.content).join('\n');
    });
  const projects = (page) =>
    page.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const req = indexedDB.open('ustaad');
          req.onerror = () => reject(req.error);
          req.onsuccess = () => {
            const db = req.result;
            const r = db.transaction('projects', 'readonly').objectStore('projects').getAll();
            r.onsuccess = () => resolve(JSON.stringify(r.result));
            r.onerror = () => reject(r.error);
          };
        }),
    );
  const seedProject = (page) =>
    page.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const req = indexedDB.open('ustaad');
          req.onerror = () => reject(req.error);
          req.onsuccess = () => {
            const db = req.result;
            const tx = db.transaction('projects', 'readwrite');
            tx.objectStore('projects').put(
              { id: 'p-seed', name: 'My robot', board: 'arduino-uno', createdAt: 'a', updatedAt: 'b', payload: { files: { x: 1 } } },
              'p-seed',
            );
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => reject(tx.error);
          };
        }),
    );

  // ---- persistence journey -------------------------------------------------------------------
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('l4: ' + e));
  await open(page, '/learn/l4');
  await seedProject(page);
  const projectsBefore = await projects(page);
  check(projectsBefore.includes('p-seed'), 'could not seed a project');

  const starter = await code(page);
  check(!starter.includes(MARKER), 'marker already present');
  check((await page.locator('[data-ustaad-target="run"]:visible').count()) === 1, 'expected exactly one visible Run button');
  check((await page.locator('header.app-header').count()) === 0, 'Velxio header present');

  await page.evaluate((m) => {
    const s = window.__velxioStores.useEditorStore.getState();
    s.setCode(m + '\n' + s.files[0].content);
  }, MARKER);
  await page.waitForFunction(() => document.querySelector('.u-save')?.getAttribute('data-state') === 'saved', null, { timeout: 8000 });

  // leave through the UI, then come back with a full page load
  await page.getByRole('link', { name: 'Back to Dashboard' }).click();
  await page.waitForURL((u) => u.pathname === '/' || u.pathname === '/onboarding', { timeout: 15000 });
  await open(page, '/learn/l4');
  check((await code(page)).includes(MARKER), 'edit was not restored after reopening');

  // a reload resumes the same step
  await page.goto(config.baseUrl + '/learn/l4?step=2');
  await page.waitForSelector('[data-testid="workspace-topbar"]', { timeout: 45000 });
  await page.waitForTimeout(1500);
  check(/Step 3 of 5/.test(await page.locator('body').innerText()), 'step 3 not shown for ?step=2');
  await page.reload();
  await page.waitForSelector('[data-testid="workspace-topbar"]', { timeout: 45000 });
  await page.waitForTimeout(1500);
  check(/Step 3 of 5/.test(await page.locator('body').innerText()), 'reload did not resume step 3');
  check(new URL(page.url()).searchParams.get('step') === '2', 'URL lost ?step=2');
  await page.waitForFunction(() => window.__velxioStores?.useSimulatorStore.getState().boards.length > 0, null, { timeout: 30000 });
  check((await code(page)).includes(MARKER), 'edit lost on reload');

  // Reset topic: cancel keeps the edit, confirm restores the starter
  await page.getByRole('button', { name: 'Workspace settings' }).click();
  await page.getByRole('menuitem', { name: 'Reset topic' }).click();
  await page.getByRole('dialog').waitFor();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  check((await code(page)).includes(MARKER), 'cancel removed the edit');
  await page.getByRole('button', { name: 'Workspace settings' }).click();
  await page.getByRole('menuitem', { name: 'Reset topic' }).click();
  await page.screenshot({ path: path.join(out, 'workspace-reset-dialog.png') });
  await page.getByTestId('reset-topic-confirm').click();
  await page.getByRole('dialog').waitFor({ state: 'detached', timeout: 15000 });
  await page.waitForFunction((m) => !window.__velxioStores.useEditorStore.getState().files.some((f) => f.content.includes(m)), MARKER, { timeout: 15000 });
  check((await code(page)).includes('digitalWrite'), 'starter code missing after reset');
  check(/Step 3 of 5/.test(await page.locator('body').innerText()), 'reset moved the step');
  // reopening after a reset gives the starter, not the old edit
  await page.waitForTimeout(2500);
  await open(page, '/learn/l4');
  check(!(await code(page)).includes(MARKER), 'old edit came back after reset');

  check((await projects(page)) === projectsBefore, 'personal project records changed');
  await ctx.close();

  // ---- topics render cleanly -----------------------------------------------------------------
  for (const id of ['l1', 'l2', 'l44']) {
    const c = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const p = await c.newPage();
    p.on('pageerror', (e) => errors.push(id + ': ' + e));
    await open(p, '/learn/' + id);
    check((await p.locator('[data-ustaad-target="run"]:visible').count()) === 1, id + ': Run button count');
    const txt = await p.locator('body').innerText();
    check(!/editor\.shell\.|\?\?\?\?/.test(txt), id + ': raw i18n keys or ???? on screen');
    check(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), id + ': overflow');
    await p.screenshot({ path: path.join(out, `workspace-${id}-1366.png`) });
    await c.close();
  }

  // ---- mobile: no raw keys -------------------------------------------------------------------
  {
    const c = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const p = await c.newPage();
    p.on('pageerror', (e) => errors.push('mobile: ' + e));
    await open(p, '/learn/l2');
    const txt = await p.locator('body').innerText();
    check(!/editor\.shell\.|\?\?\?\?/.test(txt), 'mobile: raw i18n keys or ???? on screen: ' + txt.slice(0, 300));
    check(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'mobile: overflow');
    await p.screenshot({ path: path.join(out, 'workspace-l2-390.png') });
    await c.close();
  }

  // ---- screenshots: step types, both themes --------------------------------------------------
  const steps = [
    ['explain', 0],
    ['wire', 1],
    ['code', 2],
    ['run', 3],
    ['quiz', 4],
  ];
  for (const theme of ['dark', 'light']) {
    const c = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    await c.addInitScript((t) => localStorage.setItem('velxio-theme', t), theme);
    const p = await c.newPage();
    p.on('pageerror', (e) => errors.push(`${theme}: ${e}`));
    for (const [name, step] of steps) {
      await open(p, `/learn/l4?step=${step}`);
      await p.waitForTimeout(800);
      await p.screenshot({ path: path.join(out, `workspace-${theme}-${name}.png`) });
    }
    await c.close();
  }

  await browser.close();
  check(errors.length === 0, 'page errors: ' + errors.join(' | '));
  console.log('lesson-workspace OK');
}
