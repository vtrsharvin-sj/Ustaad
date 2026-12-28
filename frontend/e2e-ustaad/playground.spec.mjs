// Task 15.7: Circuit Playground and the six starter templates, in a fresh browser context.
//  - /playground shows the empty-Uno start and six templates, with no horizontal overflow (desktop and phone)
//  - "Start building" creates an empty Uno project and opens it in Advanced mode
//  - every template creates a project whose circuit is built from the topic, saved as the project's own
//    circuit, compiled through the real /api/compile and started in the simulator
// Screenshots: review/final/playground-*.png
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TEMPLATES = ['blink', 'traffic-light', 'button-led', 'temperature', 'ultrasonic', 'buzzer-alarm'];

export default async function playground({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'review', 'final');
  fs.mkdirSync(out, { recursive: true });
  const errors = [];
  const check = (ok, msg) => {
    console.log(`${ok ? 'ok  ' : 'FAIL'} playground: ${msg}`);
    if (!ok) throw new Error('playground: ' + msg);
  };
  const readProject = (page, id) =>
    page.evaluate(
      (k) =>
        new Promise((resolve, reject) => {
          const r = indexedDB.open('ustaad');
          r.onerror = () => reject(r.error);
          r.onsuccess = () => {
            const g = r.result.transaction('projects').objectStore('projects').get(k);
            g.onsuccess = () => resolve(g.result ?? null);
            g.onerror = () => reject(g.error);
          };
        }),
      id,
    );
  const projectId = (page) => new URL(page.url()).pathname.split('/').pop();
  const waitWorkspace = async (page) => {
    await page.waitForSelector('[data-testid="project-workspace"] [data-testid="workspace-topbar"]', { timeout: 90000 });
    await page.waitForFunction(() => window.__velxioStores?.useSimulatorStore.getState().boards.length > 0, null, { timeout: 90000 });
  };

  try {
    // ---- layout and the empty start (Advanced mode) ----
    for (const [w, h, theme, lang] of [[1366, 768, 'dark', 'en-IN'], [1366, 768, 'light', 'ta-IN'], [390, 844, 'dark', 'hi-IN']]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h } });
      await ctx.addInitScript(([th, lg]) => {
        localStorage.setItem('velxio-theme', th);
        localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: lg }));
      }, [theme, lang]);
      const page = await ctx.newPage();
      page.on('pageerror', (e) => errors.push(`[layout ${w}] ${e}`));
      await page.goto(`${config.baseUrl}/playground`);
      await page.waitForSelector('.u-play__title', { timeout: 30000 });
      check((await page.locator('.u-play__tpl').count()) === 6, `[${w} ${theme} ${lang}] six template cards`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      check(overflow <= 0, `[${w} ${theme} ${lang}] no horizontal overflow (${overflow})`);
      check(!/\b(playground|templates|projects)\.[a-z]/.test(await page.locator('main').innerText()), `[${w} ${lang}] no raw translation keys`);
      await page.screenshot({ path: path.join(out, `playground-${w}-${theme}-${lang.slice(0, 2)}.png`), fullPage: true });
      await ctx.close();
    }

    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    await ctx.addInitScript(() => {
      localStorage.setItem('velxio-theme', 'dark');
      if (!localStorage.getItem('ustaad-prefs-v1')) localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: 'en-IN', projectWorkspaceMode: 'beginner' }));
    });
    let page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`[journey] ${e}`));
    await page.goto(`${config.baseUrl}/playground`);
    await page.getByTestId('playground-start').click();
    await page.waitForURL(/\/projects\/[^/]+$/, { timeout: 30000 });
    await waitWorkspace(page);
    const prefs = await page.evaluate(() => JSON.parse(localStorage.getItem('ustaad-prefs-v1') ?? '{}'));
    check(prefs.projectWorkspaceMode === 'advanced', 'the empty start opens in Advanced mode');
    const advanced = await page.waitForSelector('.app[data-workspace-mode="advanced"]', { timeout: 60000 }).then(() => true, () => false);
    check(advanced, 'the editor shows Advanced mode');
    const kinds = await page.evaluate(() => window.__velxioStores.useSimulatorStore.getState().boards.map((b) => b.boardKind));
    check(kinds.length === 1 && kinds[0] === 'arduino-uno', 'one Arduino Uno on the canvas');
    check((await page.locator('[data-testid="project-name"]').innerText()).includes('Playground'), 'named Playground');
    await page.screenshot({ path: path.join(out, 'playground-empty-uno-1366.png') });
    // Templates are run in Beginner mode, where the top bar has the Run button.
    await page.evaluate(() => {
      const p = JSON.parse(localStorage.getItem('ustaad-prefs-v1') ?? '{}');
      localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ ...p, projectWorkspaceMode: 'beginner' }));
    });

    // ---- every template: built, saved as its own circuit, compiled and run ----
    for (const id of TEMPLATES) {
      await page.goto(`${config.baseUrl}/playground`);
      await page.getByTestId(`template-${id}`).click();
      await page.waitForURL(/\/projects\/[^/]+$/, { timeout: 30000 });
      await waitWorkspace(page);
      const pid = projectId(page);
      const canvas = await page.evaluate(() => {
        const s = window.__velxioStores.useSimulatorStore.getState();
        return { parts: s.components.length, wires: s.wires.filter((w) => !w.bb).length };
      });
      check(canvas.parts >= 1 && canvas.wires >= 1, `[${id}] topic circuit on the canvas (${canvas.parts} parts, ${canvas.wires} wires)`);
      await page.waitForFunction(() => document.querySelector('[data-testid="workspace-topbar"] .u-save')?.getAttribute('data-state') === 'saved', null, { timeout: 20000 });
      const doc = await readProject(page, pid);
      check(!doc.payload.templateLessonId && doc.payload.boards.length >= 1 && doc.payload.wires.length >= canvas.wires, `[${id}] saved as the project's own circuit`);

      const compile = page.waitForResponse((r) => r.url().includes('/api/compile/start') && r.request().method() === 'POST', { timeout: 180000 });
      await page.locator('[data-testid="workspace-topbar"] [data-ustaad-target="run"]').click();
      const started = await (await compile).json().catch(() => ({}));
      // The build is a job: wait for its real result, not just for the request to be accepted.
      let result = null;
      const deadline = Date.now() + 240000;
      while (started.job_id && Date.now() < deadline) {
        const st = await page.evaluate(async (j) => (await fetch(`/api/compile/status/${j}`)).json().catch(() => null), started.job_id);
        if (st?.state === 'done' || st?.state === 'error') { result = st.result ?? { success: false, error: st.error }; break; }
        await page.waitForTimeout(1000);
      }
      check(result?.success === true, `[${id}] compiles (${result?.success === true ? 'build succeeded' : String(result?.error ?? result?.stderr ?? 'no result').slice(0, 140)})`);
      await page.waitForFunction(() => window.__velxioStores.useSimulatorStore.getState().boards.some((b) => b.running), null, { timeout: 60000 });
      check(true, `[${id}] runs in the simulator`);
      await page.screenshot({ path: path.join(out, `playground-template-${id}.png`) });
      await page.locator('[data-testid="workspace-topbar"] [data-ustaad-target="stop"]').click().catch(() => {});
    }

    // ---- they are listed in My Projects ----
    await page.goto(`${config.baseUrl}/projects`);
    await page.waitForSelector('.u-pcard__name', { timeout: 20000 });
    check((await page.locator('.u-pcard__name').count()) === 7, 'seven projects listed (empty start + six templates)');
    check((await page.locator('.u-pcard__thumb img[src^="data:image/svg"]').count()) >= 6, 'template projects have thumbnails');
    await page.screenshot({ path: path.join(out, 'playground-projects-list-1366.png'), fullPage: true });
    await ctx.close();
    check(errors.length === 0, `no page errors (${errors.join(' | ')})`);
  } finally {
    await browser.close();
  }
}
