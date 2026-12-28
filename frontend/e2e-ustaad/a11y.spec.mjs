// Task 17.1: accessibility audit. axe-core (local copy from node_modules, injected only in this test) on every
// Ustaad page in both themes, plus a keyboard-only walk through onboarding, the dashboard, one topic and
// Settings: visible focus on every stop, dialogs trap focus and Escape closes them.
// Fails on any serious or critical axe violation. Report: review/final/a11y-report.json
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const PROJECT_ID = 'a11y-project';

export const PAGES = [
  ['dashboard', '/'],
  ['learning-path', '/learn'],
  ['projects', '/projects'],
  ['playground', '/playground'],
  ['achievements', '/achievements'],
  ['settings', '/settings'],
  ['certificate', '/certificate'],
  ['about', '/about'],
  ['not-found', '/no-such-page'],
  ['topic-l4', '/learn/l4?step=1'],
  ['project', `/projects/${PROJECT_ID}`],
];

/** Seeds an onboarded learner and one project; returns nothing. */
export async function seed(page, baseUrl) {
  await page.goto(baseUrl + '/about');
  await page.waitForSelector('h1');
  const ps = await page.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/ustaad/services/progressStore.ts')) ?? '/src/ustaad/services/progressStore.ts');
  await page.evaluate(async (u) => (await import(u)).progressStore.setOnboarded({ displayName: 'Asha' }), ps);
  await page.evaluate(
    (id) =>
      new Promise((resolve, reject) => {
        const r = indexedDB.open('ustaad');
        r.onerror = () => reject(r.error);
        r.onsuccess = () => {
          const tx = r.result.transaction('projects', 'readwrite');
          tx.objectStore('projects').put(
            {
              id, name: 'Accessible robot', board: 'arduino-uno', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
              payload: { files: { 'group-arduino-uno': [{ name: 'sketch.ino', content: 'void setup(){}\nvoid loop(){}\n' }] }, activeGroupId: 'group-arduino-uno', components: [], wires: [], boards: [{ id: 'arduino-uno', boardKind: 'arduino-uno', x: 50, y: 50 }], activeBoardId: 'arduino-uno' },
            },
            id,
          );
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => reject(tx.error);
        };
      }),
    PROJECT_ID,
  );
}

export async function settle(page, url) {
  if (url.startsWith('/learn/') || url.startsWith('/projects/')) {
    await page.waitForSelector('[data-testid="workspace-topbar"]', { timeout: 90000 });
    await page.waitForFunction(() => window.__velxioStores?.useSimulatorStore.getState().boards.length > 0, null, { timeout: 90000 });
    await page.waitForTimeout(2500);
  } else {
    await page.waitForSelector('main h1, h1', { timeout: 30000 });
    await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(600);
  }
}

export default async function a11y({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const out = path.join(here, 'review', 'final');
  fs.mkdirSync(out, { recursive: true });
  const errors = [];
  const report = [];
  let failures = 0;
  const check = (ok, msg) => {
    console.log(`${ok ? 'ok  ' : 'FAIL'} a11y: ${msg}`);
    if (!ok) failures++;
  };
  try {
    for (const theme of ['dark', 'light']) {
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
      await ctx.addInitScript(([th]) => {
        localStorage.setItem('velxio-theme', th);
        if (!localStorage.getItem('ustaad-prefs-v1')) localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: 'en-IN' }));
      }, [theme]);
      const page = await ctx.newPage();
      page.on('pageerror', (e) => errors.push(`[${theme}] ${e}`));
      await page.route('**/api/ustaad/tts', (r) => r.fulfill({ status: 503, body: '' }));
      await seed(page, config.baseUrl);
      for (const [name, url] of PAGES) {
        await page.goto(config.baseUrl + url);
        await settle(page, url);
        await page.addScriptTag({ content: AXE });
        const res = await page.evaluate(async () => {
          // Velxio's own editor canvas and Monaco are outside the Ustaad audit scope; Ustaad chrome around them is audited.
          const r = await window.axe.run(
            { exclude: [['.monaco-editor'], ['[data-velxio-slot="canvas"]'], ['.canvas-content'], ['wokwi-arduino-uno'], ['svg.wire-layer']] },
            { resultTypes: ['violations'] },
          );
          return r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 6).map((n) => ({ target: n.target.join(' '), html: n.html.slice(0, 160), summary: n.failureSummary?.slice(0, 220) })) }));
        });
        const bad = res.filter((v) => v.impact === 'serious' || v.impact === 'critical');
        report.push({ theme, page: name, violations: res });
        check(bad.length === 0, `[${theme}] ${name}: no serious/critical violations${bad.length ? ' -> ' + bad.map((v) => `${v.id}(${v.nodes.length}): ${v.nodes.map((n) => n.target).join(', ')}`).join(' | ') : ''}`);
      }
      await ctx.close();
    }

    // ---- keyboard-only walk ----
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    await ctx.addInitScript(() => {
      localStorage.setItem('velxio-theme', 'dark');
      localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: 'en-IN' }));
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`[keyboard] ${e}`));
    await page.route('**/api/ustaad/tts', (r) => r.fulfill({ status: 503, body: '' }));
    const focusInfo = () =>
      page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return null;
        const cs = getComputedStyle(el);
        const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || (cs.boxShadow && cs.boxShadow !== 'none');
        const r = el.getBoundingClientRect();
        return { tag: el.tagName, name: (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40), ring: !!ring, visible: r.width > 0 && r.height > 0 };
      });
    const tabWalk = async (label, n) => {
      let unringed = [];
      let stops = 0;
      for (let i = 0; i < n; i++) {
        await page.keyboard.press('Tab');
        const f = await focusInfo();
        if (!f) continue;
        stops++;
        if (f.visible && !f.ring) unringed.push(`${f.tag}:${f.name}`);
      }
      check(stops > 3, `[keyboard] ${label}: Tab reaches controls (${stops})`);
      check(unringed.length === 0, `[keyboard] ${label}: focus ring visible on every stop${unringed.length ? ' -> ' + [...new Set(unringed)].slice(0, 8).join(', ') : ''}`);
    };

    // Onboarding with the keyboard only: Enter on the primary action until the dashboard.
    await page.goto(config.baseUrl + '/onboarding');
    await page.waitForSelector('h1', { timeout: 30000 });
    await tabWalk('onboarding', 12);
    for (let i = 0; i < 12 && new URL(page.url()).pathname.startsWith('/onboarding'); i++) {
      const primary = page.locator('main button.uc-btn--primary:visible, button.uc-btn--primary:visible').last();
      if (!(await primary.count())) break;
      await primary.focus();
      await page.keyboard.press('Enter');
      await page.waitForTimeout(400);
    }
    check(!new URL(page.url()).pathname.startsWith('/onboarding'), '[keyboard] onboarding completes with Enter only');

    await page.goto(config.baseUrl + '/');
    await settle(page, '/');
    await tabWalk('dashboard', 25);

    // Skip link is the first stop and moves focus to the main content.
    await page.goto(config.baseUrl + '/');
    await settle(page, '/');
    await page.keyboard.press('Tab');
    const first = await focusInfo();
    check(!!first && /skip/i.test(first.name), `[keyboard] the first Tab stop is the skip link (${first?.name})`);

    await page.goto(config.baseUrl + '/settings');
    await settle(page, '/settings');
    await tabWalk('settings', 40);
    // A dialog traps focus and Escape closes it, returning focus to the opener.
    const eraseBtn = page.getByRole('button', { name: /Erase all Ustaad data/i });
    await eraseBtn.focus();
    await page.keyboard.press('Enter');
    await page.waitForSelector('[role="dialog"]');
    let inside = true;
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('Tab');
      inside = inside && (await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]')));
    }
    check(inside, '[keyboard] dialog keeps focus inside');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    check((await page.locator('[role="dialog"]').count()) === 0, '[keyboard] Escape closes the dialog');
    check(await page.evaluate(() => /Erase all/i.test(document.activeElement?.textContent ?? '')), '[keyboard] focus returns to the opener');

    await page.goto(config.baseUrl + '/learn/l4?step=0');
    await settle(page, '/learn/l4');
    await tabWalk('topic l4', 30);
    // Next step is reachable and works from the keyboard.
    const next = page.getByTestId('next-step');
    await next.focus();
    const before = await page.evaluate(() => new URL(location.href).searchParams.get('step'));
    await page.keyboard.press('Enter');
    await page.waitForTimeout(800);
    const after = await page.evaluate(() => new URL(location.href).searchParams.get('step'));
    check(before !== after, `[keyboard] Next step works with Enter (${before} -> ${after})`);
    await ctx.close();

    check(errors.length === 0, `no page errors (${errors.join(' | ')})`);
    fs.writeFileSync(path.join(out, 'a11y-report.json'), JSON.stringify(report, null, 1));
    if (failures) throw new Error(`a11y: ${failures} check(s) failed`);
  } finally {
    await browser.close();
  }
}
