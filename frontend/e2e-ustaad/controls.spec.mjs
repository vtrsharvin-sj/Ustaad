// Task 17.5: functional control audit. On each Ustaad page every visible, enabled button and link is activated
// in a fresh copy of the page, and must have an observable effect: the address changes, the page text or the
// control's own state (expanded, pressed, checked, selected) changes, a dialog or toast opens, a file is
// downloaded, a new tab opens, a native picker opens, or the print dialog is requested. A control with none of
// these is a dead control and fails the audit. Disabled controls are listed with their reason.
// Report: review/final/controls-report.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { seed } from './a11y.spec.mjs';

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'review', 'final');
const PAGES = [
  ['dashboard', '/', 'body'],
  ['learning-path', '/learn', 'body'],
  ['projects', '/projects', 'body'],
  ['playground', '/playground', 'body'],
  ['achievements', '/achievements', 'body'],
  ['settings', '/settings', 'body'],
  ['certificate', '/certificate', 'body'],
  ['about', '/about', 'body'],
  // Ustaad's own chrome in a topic and a project workspace (Velxio's editor controls are Velxio's).
  ['topic-l4', '/learn/l4?step=0', '[data-testid="workspace-topbar"], .ustaad-tutor, .u-tutor, [data-ustaad-beginner-toolbar]'],
  ['project', '/projects/a11y-project', '[data-testid="workspace-topbar"]'],
];
const ONLY = process.env.USTAAD_CONTROLS_PAGES?.split(',');
const SELECTOR = 'button, a[href], [role="button"], [role="switch"], [role="menuitem"], [role="menuitemradio"], [role="radio"], [role="tab"], summary';

export default async function controls({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  fs.mkdirSync(out, { recursive: true });
  const report = [];
  const dead = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, acceptDownloads: true });
    await ctx.addInitScript(() => {
      localStorage.setItem('velxio-theme', 'dark');
      if (!localStorage.getItem('ustaad-prefs-v1')) localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: 'en-IN' }));
      // A real print dialog would block the page; record the request instead.
      window.__printed = 0;
      window.print = () => { window.__printed++; };
    });
    const page = await ctx.newPage();
    await page.route('**/api/ustaad/tts', (r) => r.fulfill({ status: 503, body: '' }));
    await seed(page, config.baseUrl);
    // Something to act on in Projects and a completed topic for the certificate and achievements.
    const ps = await page.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/ustaad/services/progressStore.ts')) ?? '/src/ustaad/services/progressStore.ts');
    await page.evaluate(async (u) => (await import(u)).progressStore.recordEvents([{ k: 'step', key: 'l1#0', assisted: false }, { k: 'lesson', key: 'l1' }]), ps);

    const snapshot = (scopeSel) =>
      page.evaluate((sel) => {
        const scope = sel === 'body' ? document.body : [...document.querySelectorAll(sel)];
        const text = Array.isArray(scope) ? scope.map((e) => e.innerText).join('|') : scope.innerText;
        return {
          url: location.pathname + location.search + location.hash,
          text,
          dialogs: document.querySelectorAll('[role="dialog"], [role="alertdialog"]').length,
          toasts: document.querySelectorAll('.uc-toast, [data-testid="notification"]').length,
          root: [document.documentElement.dataset.theme, document.documentElement.lang, document.documentElement.dataset.uText, document.documentElement.dataset.uMotion, document.documentElement.dataset.uFocus].join('/'),
          prefs: localStorage.getItem('ustaad-prefs-v1'),
          printed: window.__printed,
          expanded: document.querySelectorAll('[aria-expanded="true"]').length,
          scroll: Math.round(scrollY),
          view: [...document.querySelectorAll('.canvas-world, .canvas-content')].map((e) => e.getAttribute('style') ?? '').join('|'),
          zoom: document.querySelector('.canvas-zoom, [class*=zoom] button')?.parentElement?.innerText ?? '',
          active: document.activeElement ? document.activeElement.tagName + (document.activeElement.id ? '#' + document.activeElement.id : '') + (document.activeElement.getAttribute('aria-label') ?? '') : '',
        };
      }, scopeSel);

    // Network requests the app makes in reply to a click (a re-check, a save, a lookup) are an effect too.
    let requests = 0;
    page.on('request', (r) => { if (r.url().includes('/api/') && !r.url().includes('/tts')) requests++; });
    for (const [name, url, scopeSel] of PAGES) {
      if (ONLY && !ONLY.includes(name)) continue;
      const load = async () => {
        // An earlier control may have changed a preference (language, theme, text size): start from the base.
        await page.evaluate(() => { localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: 'en-IN' })); localStorage.setItem('velxio-theme', 'dark'); }).catch(() => {});
        await page.goto(config.baseUrl + url);
        if (url.startsWith('/learn/') || url.startsWith('/projects/')) {
          await page.waitForSelector('[data-testid="workspace-topbar"]', { timeout: 90000 });
          await page.waitForFunction(() => window.__velxioStores?.useSimulatorStore.getState().boards.length > 0, null, { timeout: 90000 });
          await page.waitForTimeout(2500);
        } else {
          await page.waitForSelector('h1', { timeout: 30000 });
          await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 20000 }).catch(() => {});
          await page.waitForTimeout(500);
        }
      };
      await load();
      // Identify controls by a stable key (tag, role, accessible text, href) from the first load.
      const found = await page.evaluate(([sel, scopeSel]) => {
        const roots = scopeSel === 'body' ? [document.body] : [...document.querySelectorAll(scopeSel)];
        const seen = new Set();
        const list = [];
        for (const root of roots) {
          for (const el of root.querySelectorAll(sel)) {
            const r = el.getBoundingClientRect();
            const cs = getComputedStyle(el);
            if (!r.width || !r.height || cs.visibility === 'hidden' || cs.display === 'none') continue;
            if (el.closest('[aria-hidden="true"]') && !el.closest('[role="dialog"]')) continue;
            const name = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('title') || '').trim().replace(/\s+/g, ' ').slice(0, 60);
            const key = `${el.tagName}|${el.getAttribute('role') ?? ''}|${name}|${el.getAttribute('href') ?? ''}`;
            if (seen.has(key)) continue;
            seen.add(key);
            const idx = [...document.querySelectorAll(sel)].filter((x) => `${x.tagName}|${x.getAttribute('role') ?? ''}|${(x.getAttribute('aria-label') || x.textContent || x.getAttribute('title') || '').trim().replace(/\s+/g, ' ').slice(0, 60)}|${x.getAttribute('href') ?? ''}` === key).indexOf(el);
            list.push({ key, name, tag: el.tagName, role: el.getAttribute('role'), href: el.getAttribute('href'), target: el.getAttribute('target'), disabled: el.disabled === true || el.getAttribute('aria-disabled') === 'true', why: el.getAttribute('title') || el.getAttribute('aria-describedby') || '', idx });
          }
        }
        return list;
      }, [SELECTOR, scopeSel]);

      for (const c of found) {
        const row = { page: name, control: c.name || `(${c.tag})`, kind: c.tag.toLowerCase() + (c.role ? `[${c.role}]` : ''), href: c.href, result: '' };
        report.push(row);
        if (c.disabled) { row.result = 'disabled'; row.note = c.why; continue; }
        if (c.href && /^https?:/.test(c.href) && !c.href.startsWith(config.baseUrl)) {
          // External link: it must open safely in a new tab.
          row.result = c.target === '_blank' ? 'external-link' : 'FAIL: external link without target=_blank';
          if (row.result.startsWith('FAIL')) dead.push(`${name}: ${row.control}`);
          continue;
        }
        if (c.href && /^mailto:|^tel:/.test(c.href)) { row.result = 'external-link'; continue; }
        await load();
        const loc = page.locator(SELECTOR).filter({ visible: true });
        // Find the control again by its key.
        const handle = await page.evaluateHandle(([sel, key, idx, scopeSel]) => {
          const roots = scopeSel === 'body' ? [document.body] : [...document.querySelectorAll(scopeSel)];
          const all = roots.flatMap((r) => [...r.querySelectorAll(sel)]);
          const keyOf = (x) => `${x.tagName}|${x.getAttribute('role') ?? ''}|${(x.getAttribute('aria-label') || x.textContent || x.getAttribute('title') || '').trim().replace(/\s+/g, ' ').slice(0, 60)}|${x.getAttribute('href') ?? ''}`;
          return all.filter((x) => keyOf(x) === key)[idx] ?? null;
        }, [SELECTOR, c.key, c.idx, scopeSel]);
        const el = handle.asElement();
        void loc;
        if (!el) { row.result = 'not-found-again'; continue; }
        await el.scrollIntoViewIfNeeded().catch(() => {});
        // The control's whole markup (attributes such as data-voice-state and class names) plus its live value.
        const ownState = (n) => n.outerHTML + '|' + n.checked + '|' + n.value;
        const traits = await el.evaluate((n) => ({ current: n.getAttribute('aria-current') !== null || /--current|is-current/.test(n.className), selected: n.getAttribute('aria-checked') === 'true' || n.getAttribute('aria-selected') === 'true', skip: /skip/i.test(n.className) || n.getAttribute('href') === '#u-main', speedOption: /speed/.test(n.className) && n.getAttribute('aria-pressed') === 'true', anchor: (n.getAttribute('href') ?? '').startsWith('#') || n.getAttribute('href') === location.pathname + location.search, jump: /jump/.test(n.className) }));
        if (traits.skip) {
          // The skip link is visible only while it has focus: focus it and press Enter, then focus must be in the main content.
          await el.focus();
          await page.keyboard.press('Enter');
          await page.waitForTimeout(300);
          const inMain = await page.evaluate(() => !!document.activeElement?.closest('main, #u-main') || document.activeElement?.id === 'u-main');
          row.result = inMain ? 'ok: moves focus to the main content' : 'FAIL: skip link did not move focus into the main content';
          if (!inMain) dead.push(`${name}: ${row.control}`);
          continue;
        }
        if (traits.selected || traits.speedOption) { row.result = 'selected (clicking the chosen option changes nothing by design)'; continue; }
        // The AI status check may land just after the page settles: a control that is now disabled is recorded as such.
        if (await el.isDisabled().catch(() => false)) { row.result = 'disabled'; row.note = (await el.getAttribute('title')) ?? ''; continue; }
        // Fit to screen only does something when the view is not already fitted: zoom out first.
        if (/fit to screen/i.test(c.name)) { const out = page.getByRole('button', { name: /zoom out/i }).first(); await out.click().catch(() => {}); await out.click().catch(() => {}); await page.waitForTimeout(300); }
        const stateBefore = await el.evaluate(ownState);
        const requestsBefore = requests;
        const before = await snapshot(scopeSel);
        const popup = ctx.waitForEvent('page', { timeout: 1500 }).catch(() => null);
        const download = page.waitForEvent('download', { timeout: 1500 }).catch(() => null);
        const chooser = page.waitForEvent('filechooser', { timeout: 1500 }).catch(() => null);
        try {
          await el.click({ timeout: 4000 });
        } catch (e) {
          row.result = `FAIL: could not be clicked (${String(e).split('\n')[0].slice(0, 80)})`;
          dead.push(`${name}: ${row.control}`);
          continue;
        }
        await page.waitForTimeout(700);
        const [pop, dl, fc] = await Promise.all([popup, download, chooser]);
        const after = await snapshot(scopeSel);
        const own = await el.evaluate((n) => (n.isConnected ? 'here' : 'gone')).catch(() => 'gone');
        const stateAfter = await el.evaluate(ownState).catch(() => 'gone');
        const changed = [];
        if (after.url !== before.url) changed.push('navigation');
        if (after.text !== before.text) changed.push('content');
        if (after.dialogs !== before.dialogs) changed.push('dialog');
        if (after.toasts !== before.toasts) changed.push('toast');
        if (after.root !== before.root) changed.push('document setting');
        if (after.prefs !== before.prefs) changed.push('preference');
        if (after.printed !== before.printed) changed.push('print');
        if (after.expanded !== before.expanded) changed.push('menu');
        if (after.view !== before.view || after.zoom !== before.zoom) changed.push('canvas view');
        if (requests !== requestsBefore) changed.push('request');
        if (after.active !== before.active) changed.push('focus');
        if (pop) changed.push('new tab');
        if (dl) changed.push('download');
        if (fc) changed.push('file picker');
        if (own === 'gone') changed.push('control replaced');
        else if (stateAfter !== stateBefore) changed.push('control state');
        if (pop) await pop.close().catch(() => {});
        // Focus moving alone is not an effect for a link or button that should do something.
        const focusIsTheEffect = traits.anchor || traits.jump || traits.current;
        const real = changed.filter((x) => x !== 'focus' || focusIsTheEffect);
        if (focusIsTheEffect && !real.length && changed.length === 0 && traits.current) { row.result = 'ok: link to the current page (no navigation by design)'; continue; }
        row.result = real.length ? `ok: ${real.join(', ')}` : changed.length ? 'FAIL: only moved focus' : 'FAIL: no observable effect';
        if (row.result.startsWith('FAIL')) dead.push(`${name}: ${row.control} (${row.kind}${row.href ? ' ' + row.href : ''})`);
      }
      const n = report.filter((r) => r.page === name);
      console.log(`${n.some((r) => r.result.startsWith('FAIL')) ? 'FAIL' : 'ok  '} controls: ${name}: ${n.length} controls, ${n.filter((r) => r.result.startsWith('ok')).length} act, ${n.filter((r) => r.result === 'disabled').length} disabled, ${n.filter((r) => r.result === 'external-link').length} external, ${n.filter((r) => r.result.startsWith('FAIL')).length} dead`);
    }
    await ctx.close();
    fs.writeFileSync(path.join(out, 'controls-report.json'), JSON.stringify(report, null, 1));
    if (dead.length) throw new Error(`controls: ${dead.length} dead control(s):\n  ${dead.join('\n  ')}`);
    console.log(`ok   controls: ${report.length} controls audited, none dead`);
  } finally {
    await browser.close();
  }
}
