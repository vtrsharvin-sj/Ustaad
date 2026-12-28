// Task 15.3: project workspace, autosave and crash recovery, in a fresh browser context.
//  - a project created through IndexedDB opens at /projects/<id>; edits are saved and verified ("Saved" only then)
//  - closing the page abruptly keeps a copy of unsaved work; reopening offers Restore / Discard
//  - a full disk (stubbed IDBObjectStore.put) keeps the work, shows a persistent notice with Export, then recovers
//  - an unknown project id shows a friendly page; the same recovery works for topic workspaces
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const PROJECT_ID = 'e2e-autosave-project';
const SAVED = '// SAVED BEFORE';
const EDIT1 = '// EDIT ONE 15.3';
const EDIT2 = '// EDIT TWO UNSAVED 15.3';
const EDIT3 = '// EDIT THREE DISCARDED 15.3';
const EDIT4 = '// EDIT FOUR FULL DISK 15.3';
const TOPIC_EDIT = '// TOPIC UNSAVED 15.3';

export default async function run({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'review', 'final');
  fs.mkdirSync(out, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const errors = [];
  const watch = (page) => page.on('pageerror', (e) => errors.push(String(e.stack).split('\n').slice(0, 4).join(' <- ')));
  const check = (ok, msg) => {
    if (!ok) throw new Error('autosave: ' + msg);
    console.log('ok   ' + msg);
  };
  const shot = (page, name) => page.screenshot({ path: path.join(out, `autosave-${name}.png`) });

  const readDoc = (page, store, key) =>
    page.evaluate(
      ([s, k]) =>
        new Promise((resolve, reject) => {
          const req = indexedDB.open('ustaad');
          req.onerror = () => reject(req.error);
          req.onsuccess = () => {
            const get = req.result.transaction(s).objectStore(s).get(k);
            get.onsuccess = () => resolve(get.result ?? null);
            get.onerror = () => reject(get.error);
          };
        }),
      [store, key],
    );
  const codeOf = (doc) => JSON.stringify(doc?.payload?.files ?? doc?.files ?? {});
  const liveCode = (page) =>
    page.evaluate(() => window.__velxioStores.useEditorStore.getState().files.map((f) => f.content).join('\n'));
  const edit = (page, marker) =>
    page.evaluate((m) => {
      const s = window.__velxioStores.useEditorStore.getState();
      s.setCode(m + '\n' + s.files[0].content.replace(/^\/\/ [A-Z ]+15\.3\n/gm, ''));
    }, marker);
  const saveState = (page) => page.locator('[data-testid="workspace-topbar"] .u-save').first().getAttribute('data-state');
  const waitState = (page, state, timeout = 8000) =>
    page.waitForFunction(
      (st) => document.querySelector('[data-testid="workspace-topbar"] .u-save')?.getAttribute('data-state') === st,
      state,
      { timeout },
    );
  const openProject = async (page, id = PROJECT_ID) => {
    await page.goto(`${config.baseUrl}/projects/${id}`);
    await page.waitForSelector('[data-testid="project-workspace"] [data-testid="workspace-topbar"]', { timeout: 60000 });
    await page.waitForFunction(() => window.__velxioStores?.useSimulatorStore.getState().boards.length > 0, null, { timeout: 60000 });
    await page.waitForTimeout(1200); // the loader settles
  };
  // A real crash: the renderer dies without pagehide/visibilitychange, so the pending save never runs and
  // only the synchronous copy survives. (page.close() fires pagehide, and the flush then saves the work.)
  const abruptClose = async (page) => {
    const cdp = await page.context().newCDPSession(page);
    const crashed = new Promise((r) => page.once('crash', r));
    cdp.send('Page.crash').catch(() => {});
    await Promise.race([crashed, new Promise((r) => setTimeout(r, 5000))]);
    // Closing a crashed page can wait forever on some Chromium builds; do not wait for it.
    void page.close().catch(() => {});
    await new Promise((r) => setTimeout(r, 300));
  };

  try {
    // ---- a project in IndexedDB ----
    let first = await ctx.newPage();
    watch(first);
    await first.goto(config.baseUrl + '/about');
    await first.waitForLoadState('networkidle').catch(() => {});
    await first.waitForTimeout(1500); // a first dev-server load may reload once after optimising dependencies
    await first.waitForFunction(
      () =>
        new Promise((resolve) => {
          const r = indexedDB.open('ustaad');
          r.onsuccess = () => resolve(r.result.objectStoreNames.contains('projects'));
          r.onerror = () => resolve(false);
        }),
      null,
      { timeout: 30000 },
    );
    await first.evaluate(
      ([id, code]) =>
        new Promise((resolve, reject) => {
          const req = indexedDB.open('ustaad');
          req.onerror = () => reject(req.error);
          req.onsuccess = () => {
            const tx = req.result.transaction('projects', 'readwrite');
            tx.objectStore('projects').put({
              id, name: 'Autosave robot', board: 'arduino-uno',
              createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
              payload: {
                files: { 'group-arduino-uno': [{ name: 'sketch.ino', content: code }] },
                activeGroupId: 'group-arduino-uno', components: [], wires: [],
                boards: [{ id: 'arduino-uno', boardKind: 'arduino-uno', x: 50, y: 50 }],
                activeBoardId: 'arduino-uno',
              },
            }, id); // the store uses out-of-line keys (idb-keyval)
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => reject(tx.error);
          };
        }),
      [PROJECT_ID, `${SAVED}\nvoid setup() {}\nvoid loop() {}\n`],
    );
    await first.close();

    // ---- open, edit, saved only after the write ----
    let page = await ctx.newPage();
    watch(page);
    await openProject(page);
    check((await liveCode(page)).includes(SAVED), 'project code is on the canvas');
    check((await page.locator('[data-testid="project-name"]').innerText()).includes('Autosave robot'), 'project name is in the header');
    check((await page.locator('[data-testid="workspace-topbar"] [data-testid="mode-switch"], [data-testid="workspace-topbar"] .u-mode').count()) > 0, 'mode switch is present');
    const lastId = await page.evaluate(() => JSON.parse(localStorage.getItem('ustaad-prefs-v1') ?? '{}').lastProjectId);
    check(lastId === PROJECT_ID, 'lastProjectId is stored');
    await shot(page, 'saved');

    await edit(page, EDIT1);
    await waitState(page, 'saving', 3000);
    check((await readDoc(page, 'projects', PROJECT_ID)).payload.files['group-arduino-uno'][0].content.includes(EDIT1) === false, 'nothing is written before the debounce');
    await waitState(page, 'saved', 8000);
    const doc1 = await readDoc(page, 'projects', PROJECT_ID);
    check(codeOf(doc1).includes(EDIT1), 'edit is in IndexedDB once Saved shows');
    check(typeof doc1.savedRev === 'number' && doc1.updatedAt !== '2026-01-01T00:00:00.000Z', 'revision and updatedAt are stored');
    check(doc1.name === 'Autosave robot' && doc1.createdAt === '2026-01-01T00:00:00.000Z', 'name and createdAt are kept');

    // ---- rename ----
    await page.locator('[data-testid="project-name"]').click();
    await page.locator('[data-testid="project-name-input"]').fill('Renamed robot');
    await page.keyboard.press('Enter');
    await waitState(page, 'saving', 3000).catch(() => {});
    await waitState(page, 'saved', 8000);
    check((await readDoc(page, 'projects', PROJECT_ID)).name === 'Renamed robot', 'rename is saved');
    await page.locator('[data-testid="project-name"]').click();
    await page.locator('[data-testid="project-name-input"]').fill('');
    await page.keyboard.press('Enter');
    check((await page.locator('#u-pname-error').count()) === 1, 'an empty name shows an error');
    await page.keyboard.press('Escape');

    // ---- crash: unsaved edit survives an abrupt close ----
    await edit(page, EDIT2);
    await page.waitForTimeout(800); // journal written (500ms), debounced save not yet (1500ms)
    const journal = await page.evaluate(() => localStorage.getItem('ustaad-recovery-v1:project:e2e-autosave-project'));
    check(!!journal && journal.includes(EDIT2), 'a synchronous copy of the unsaved edit exists');
    await abruptClose(page);

    page = await ctx.newPage();
    watch(page);
    await openProject(page);
    check((await page.locator('[data-testid="recovery-banner"]').count()) === 1, 'Restore unsaved changes banner is offered');
    check(!(await liveCode(page)).includes(EDIT2), 'the unsaved copy is not applied before the learner chooses');
    check((await liveCode(page)).includes(EDIT1), 'the last saved version is shown');
    await shot(page, 'recovery-banner');
    await page.locator('[data-testid="recovery-restore"]').click();
    await page.waitForFunction((m) => window.__velxioStores.useEditorStore.getState().files.some((f) => f.content.includes(m)), EDIT2);
    await waitState(page, 'saved', 8000);
    check((await page.locator('[data-testid="recovery-banner"]').count()) === 0, 'banner closes after Restore');
    check(codeOf(await readDoc(page, 'projects', PROJECT_ID)).includes(EDIT2), 'restored work is saved to IndexedDB');
    check((await page.evaluate(() => localStorage.getItem('ustaad-recovery-v1:project:e2e-autosave-project'))) === null, 'the copy is removed after the verified save');

    // ---- crash again, then Discard ----
    await edit(page, EDIT3);
    await page.waitForTimeout(800);
    await abruptClose(page);
    page = await ctx.newPage();
    watch(page);
    await openProject(page);
    check((await page.locator('[data-testid="recovery-banner"]').count()) === 1, 'banner is offered again');
    await page.locator('[data-testid="recovery-discard"]').click();
    check((await page.locator('[data-testid="recovery-banner"]').count()) === 0, 'banner closes after Discard');
    check((await liveCode(page)).includes(EDIT2) && !(await liveCode(page)).includes(EDIT3), 'discard keeps the saved version');
    check((await page.evaluate(() => localStorage.getItem('ustaad-recovery-v1:project:e2e-autosave-project'))) === null, 'discard removes the copy');
    await page.reload();
    await page.waitForSelector('[data-testid="project-workspace"] [data-testid="workspace-topbar"]', { timeout: 60000 });
    check((await page.locator('[data-testid="recovery-banner"]').count()) === 0, 'no banner after a clean reload');

    // ---- full disk ----
    await page.waitForFunction(() => window.__velxioStores.useSimulatorStore.getState().boards.length > 0);
    await page.waitForTimeout(1200);
    await page.evaluate(() => {
      const orig = IDBObjectStore.prototype.put;
      window.__origPut = orig;
      window.__fullDisk = true;
      IDBObjectStore.prototype.put = function (...a) {
        if (window.__fullDisk && this.name === 'projects') throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
        return orig.apply(this, a);
      };
    });
    await edit(page, EDIT4);
    await waitState(page, 'error', 8000);
    check(true, 'status shows an error while the disk is full');
    check((await saveState(page)) !== 'saved', 'never Saved while the write fails');
    const toast = page.locator('.uc-toast--error');
    await toast.first().waitFor({ timeout: 5000 });
    check((await toast.first().innerText()).toLowerCase().includes('storage is full'), 'persistent "storage is full" notification is shown');
    check((await toast.locator('.uc-toast__action').first().innerText()).includes('Export project'), 'Export project action is offered');
    check(!codeOf(await readDoc(page, 'projects', PROJECT_ID)).includes(EDIT4), 'the failed edit is not claimed as saved');
    check((await liveCode(page)).includes(EDIT4), 'the work is still open in the editor');
    await shot(page, 'quota-error');
    await page.evaluate(() => {
      window.__fullDisk = false;
    });
    await waitState(page, 'saved', 15000); // retry with backoff
    check(codeOf(await readDoc(page, 'projects', PROJECT_ID)).includes(EDIT4), 'the work is saved once space is back');
    await page.waitForFunction(() => document.querySelectorAll('.uc-toast--error').length === 0, null, { timeout: 5000 });
    check(true, 'the full-disk notification goes away after the save works');

    // ---- phone layout ----
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(800);
    check(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'no horizontal overflow at 390x844');
    await shot(page, 'mobile');
    await page.close();

    // ---- unknown project ----
    page = await ctx.newPage();
    watch(page);
    await page.goto(`${config.baseUrl}/projects/does-not-exist`);
    await page.waitForSelector('[data-testid="project-missing"]', { timeout: 30000 });
    check((await page.locator('[data-testid="project-missing"] a[href="/projects"]').count()) === 1, 'missing project links back to My Projects');
    await shot(page, 'missing');
    await page.close();

    // ---- topic workspace recovery ----
    page = await ctx.newPage();
    watch(page);
    const openTopic = async () => {
      await page.goto(`${config.baseUrl}/learn/l4`);
      await page.waitForSelector('[data-testid="lesson-workspace"] [data-testid="workspace-topbar"]', { timeout: 60000 });
      await page.waitForFunction(() => window.__velxioStores?.useSimulatorStore.getState().boards.length > 0, null, { timeout: 60000 });
      await page.waitForTimeout(1500);
    };
    await openTopic();
    await edit(page, TOPIC_EDIT);
    await page.waitForTimeout(800);
    await abruptClose(page);
    page = await ctx.newPage();
    watch(page);
    await openTopic();
    check((await page.locator('[data-testid="recovery-banner"]').count()) === 1, 'topic workspace offers Restore unsaved changes');
    await shot(page, 'topic-recovery');
    await page.locator('[data-testid="recovery-restore"]').click();
    await page.waitForFunction((m) => window.__velxioStores.useEditorStore.getState().files.some((f) => f.content.includes(m)), TOPIC_EDIT);
    await waitState(page, 'saved', 8000);
    check(codeOf(await readDoc(page, 'lessonWorkspaces', 'l4')).includes(TOPIC_EDIT), 'restored topic work is saved');
    // a topic never touches the project
    check(codeOf(await readDoc(page, 'projects', PROJECT_ID)).includes(EDIT4), 'the project is unchanged by the topic');
    await page.close();

    check(errors.length === 0, `no page errors (${errors.join(' | ')})`);
  } finally {
    await browser.close();
  }
}
