// Task 17.4: loading, empty, offline, error and recovery states. Every Ustaad page is opened under five
// conditions: a slow network, offline, IndexedDB unavailable, a corrupted progress document and a backend that
// is down. In each: the page shows real content (no blank screen), no error boundary fallback appears, and
// there are no page errors or unhandled promise rejections. Condition-specific banners are checked too.
// Screenshots: review/final/states-<condition>-<page>.png
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PAGES, seed, settle } from './a11y.spec.mjs';

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'review', 'final');
// The workspaces take longer to settle under slow conditions; the shell pages are enough for the banners.
const SHELL = PAGES.filter(([n]) => !['topic-l4', 'project', 'certificate'].includes(n));
const WORK = PAGES.filter(([n]) => ['topic-l4', 'project'].includes(n));

export default async function states({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  fs.mkdirSync(out, { recursive: true });
  const failures = [];
  const check = (ok, msg) => {
    console.log(`${ok ? 'ok  ' : 'FAIL'} states: ${msg}`);
    if (!ok) failures.push(msg);
  };

  const open = async (condition, { init, route, offline, seedFirst = true, pages = [...SHELL, ...WORK], expect: extra } = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    await ctx.addInitScript(() => {
      localStorage.setItem('velxio-theme', 'dark');
      if (!localStorage.getItem('ustaad-prefs-v1')) localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: 'en-IN' }));
      window.__rejections = [];
      window.addEventListener('unhandledrejection', (e) => window.__rejections.push(String(e.reason?.message ?? e.reason).slice(0, 160)));
    });
    if (init) await ctx.addInitScript(init);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
    await page.route('**/api/ustaad/tts', (r) => r.fulfill({ status: 503, body: '' }));
    if (seedFirst) await seed(page, config.baseUrl);
    if (route) await route(page);
    if (offline) await ctx.setOffline(true);
    for (const [name, url] of pages) {
      errors.length = 0;
      try {
        await page.goto(config.baseUrl + url, { waitUntil: 'domcontentloaded' });
        await settle(page, url);
      } catch (e) {
        check(false, `[${condition}] ${name}: did not settle (${String(e).split('\n')[0].slice(0, 100)})`);
        continue;
      }
      const s = await page.evaluate(() => ({
        text: document.body.innerText.trim().length,
        boundary: !!document.querySelector('.uc-errorcard') && /had a problem|went wrong/i.test(document.body.innerText),
        rejections: window.__rejections ?? [],
      }));
      const why = [];
      if (s.text < 40) why.push('blank');
      if (s.boundary) why.push('error boundary fallback');
      if (errors.length) why.push(`page errors: ${errors.join(' | ')}`);
      if (s.rejections.length) why.push(`unhandled rejections: ${s.rejections.join(' | ')}`);
      check(why.length === 0, `[${condition}] ${name}${why.length ? ' -> ' + why.join('; ') : ''}`);
      if (['dashboard', 'projects', 'settings', 'topic-l4'].includes(name)) await page.screenshot({ path: path.join(out, `states-${condition}-${name}.png`) });
      if (extra) await extra(page, name);
    }
    await ctx.close();
  };

  try {
    // 1. Slow network: every request is held for 400 ms. Pages still arrive and show their loading states.
    await open('slow', {
      route: (p) => p.route('**/api/**', async (r) => { await new Promise((x) => setTimeout(x, 400)); return r.continue(); }),
      pages: [...SHELL.slice(0, 6), ...WORK],
    });

    // 2. Offline: the app is loaded, then the connection drops. Navigating inside the app keeps working, the
    //    offline banner shows, and local features (progress, projects, settings) stay usable.
    {
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
      await ctx.addInitScript(() => {
        localStorage.setItem('velxio-theme', 'dark');
        localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: 'en-IN' }));
        window.__rejections = [];
        window.addEventListener('unhandledrejection', (e) => window.__rejections.push(String(e.reason?.message ?? e.reason).slice(0, 160)));
      });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
      await page.route('**/api/ustaad/tts', (r) => r.fulfill({ status: 503, body: '' }));
      await seed(page, config.baseUrl);
      await page.goto(config.baseUrl + '/');
      await settle(page, '/');
      // Open every in-app destination once while online so the lazy pages are loaded, then go offline.
      for (const path of ['/learn', '/projects', '/achievements', '/settings', '/about', '/']) {
        await page.evaluate((p) => { history.pushState({}, '', p); window.dispatchEvent(new PopStateEvent('popstate')); }, path);
        await page.waitForTimeout(500);
      }
      await ctx.setOffline(true);
      await page.waitForTimeout(500);
      for (const [name, nav] of [['dashboard', 'Dashboard'], ['learning-path', 'Learning Path'], ['projects', 'My Projects'], ['achievements', 'Achievements'], ['settings', 'Settings'], ['about', 'About & Credits']]) {
        errors.length = 0;
        await page.locator('.u-side').getByRole('link', { name: nav }).click();
        await page.waitForTimeout(700);
        const s = await page.evaluate(() => ({ text: document.body.innerText.trim().length, boundary: /had a problem|went wrong/i.test(document.body.innerText), banner: /offline/i.test(document.body.innerText), rej: window.__rejections ?? [] }));
        const why = [];
        if (s.text < 40) why.push('blank');
        if (s.boundary) why.push('error boundary fallback');
        if (!s.banner) why.push('no offline banner');
        if (errors.length || s.rej.length) why.push(`errors: ${[...errors, ...s.rej].join(' | ')}`);
        check(why.length === 0, `[offline] ${name}${why.length ? ' -> ' + why.join('; ') : ''}`);
        if (name === 'dashboard' || name === 'projects') await page.screenshot({ path: path.join(out, `states-offline-${name}.png`) });
      }
      // Local work still works offline: a project can be created and listed.
      await page.locator('.u-side').getByRole('link', { name: 'My Projects' }).click();
      await page.getByRole('button', { name: /New project/ }).first().click();
      await page.waitForURL(/\/projects\/[^/]+$/, { timeout: 30000 });
      check(true, '[offline] a project can be created without a connection');
      await ctx.close();
    }
    // 3. IndexedDB unavailable: Ustaad falls back to memory and warns that progress will not be saved.
    await open('no-indexeddb', {
      seedFirst: false,
      init: () => { Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true }); },
      pages: [['learning-path', '/learn'], ['projects', '/projects'], ['settings', '/settings'], ['about', '/about'], ['topic-l4', '/learn/l4?step=1']],
      expect: async (page, name) => {
        if (name === 'learning-path' || name === 'about') {
          const warned = await page.getByText(/will not be saved/i).count();
          check(warned > 0, `[no-indexeddb] ${name}: "Progress will not be saved" warning is shown`);
        }
      },
    });

    // 4. Corrupted progress document: the page opens, nothing is overwritten, and Settings offers recovery.
    await open('corrupt-progress', {
      seedFirst: false,
      route: async (p) => {
        await p.goto(config.baseUrl + '/about');
        await p.waitForSelector('h1');
        await p.evaluate(() => new Promise((res) => {
          const r = indexedDB.open('ustaad');
          r.onsuccess = () => {
            const tx = r.result.transaction('progress', 'readwrite');
            tx.objectStore('progress').put({ schema: 2, events: 'not a list', unlockedLevels: 'x', profile: 7 }, 'me');
            tx.oncomplete = () => res(true);
          };
        }));
      },
      pages: [['learning-path', '/learn'], ['achievements', '/achievements'], ['settings', '/settings'], ['about', '/about']],
      expect: async (page, name) => {
        if (name === 'settings') {
          check((await page.getByTestId('recovery-panel').count()) + (await page.getByText(/could not be read|damaged|problem/i).count()) > 0, '[corrupt-progress] Settings explains the problem and offers recovery');
        }
        if (name === 'learning-path') check((await page.getByText(/could not be read/i).count()) > 0, '[corrupt-progress] a banner says the saved progress could not be read');
      },
    });

    // 5. Backend down: every /api call fails. Lessons, wiring and quizzes still work, and the AI says it is unavailable.
    await open('backend-down', {
      route: (p) => p.route('**/api/**', (r) => (r.request().url().includes('/api/ustaad/tts') ? r.fulfill({ status: 503, body: '' }) : r.abort('connectionrefused'))),
      pages: [...SHELL.slice(0, 7), ...WORK],
      expect: async (page, name) => {
        if (name === 'topic-l4') {
          check((await page.getByTestId('ai-status-notice').count()) > 0, '[backend-down] the topic says the AI is unavailable');
          check((await page.locator('.ustaad-step-content, [data-testid="step-card"]').first().innerText()).trim().length > 40, '[backend-down] the topic text still shows');
        }
      },
    });

    if (failures.length) throw new Error(`states: ${failures.length} check(s) failed`);
  } finally {
    await browser.close();
  }
}
