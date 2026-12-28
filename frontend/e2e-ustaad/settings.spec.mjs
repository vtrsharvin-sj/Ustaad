// Task 15.8: Settings. Choices persist across a reload, storage information is shown, and progress
// survives an export, an erase and an import. Every context here is fresh (its own storage).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const SHOTS = path.join(here, 'review', 'final');

const assert = (cond, msg) => {
  if (!cond) throw new Error(msg);
};

const AT = '2026-03-04T10:00:00.000Z';
const FILE = {
  app: 'ustaad',
  kind: 'progress',
  schema: 2,
  exportedAt: AT,
  data: {
    schema: 2,
    events: [
      { k: 'step', key: 'l1#0', at: AT, assisted: false },
      { k: 'step', key: 'l1#1', at: AT, assisted: false },
      { k: 'lesson', key: 'l1', at: AT },
    ],
    unlockedLevels: [1],
    profile: { displayName: 'Priya', experience: 'some', preference: 'text' },
    onboardedAt: AT,
    weeklyGoal: 4,
  },
};

async function newPage(browser, config, viewport = { width: 1366, height: 768 }, prefs = null) {
  const ctx = await browser.newContext({ viewport, acceptDownloads: true });
  if (prefs) {
    await ctx.addInitScript((p) => {
      if (!localStorage.getItem('ustaad-prefs-v1')) localStorage.setItem('ustaad-prefs-v1', JSON.stringify(p.prefs));
      localStorage.setItem('velxio-theme', p.theme);
    }, prefs);
  }
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${config.baseUrl}/settings`);
  await page.waitForSelector('.u-set');
  await page.waitForSelector('[data-testid="storage-info"]');
  return { ctx, page, errors };
}

async function exportProgress(page) {
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export progress' }).click(),
  ]);
  const p = await dl.path();
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

async function importFile(page, file) {
  await page.setInputFiles('[data-testid="import-progress-input"]', {
    name: 'progress.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(file)),
  });
  await page.getByRole('dialog').waitFor();
}

export default async function run({ chromium, config }) {
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch(config.launchOptions);
  try {
    // ---- storage information, import, export, erase, import again ----
    {
      const { ctx, page, errors } = await newPage(browser, config);
      const info = await page.locator('[data-testid="storage-info"]').innerText();
      assert(/IndexedDB/.test(info), `storage mode not shown: ${info}`);
      assert(/\d/.test(info), 'storage usage not shown');

      // A broken file changes nothing and opens no dialog.
      await page.setInputFiles('[data-testid="import-progress-input"]', { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('nope') });
      await page.waitForTimeout(300);
      assert((await page.getByRole('dialog').count()) === 0, 'dialog opened for a broken file');

      // Import shows before/after and waits for confirmation.
      await importFile(page, FILE);
      const cmp = await page.locator('[data-testid="import-compare"]').innerText();
      assert(/XP\s+0\s+30/.test(cmp.replace(/\s+/g, ' ')), `comparison wrong: ${cmp}`);
      await page.screenshot({ path: path.join(SHOTS, 'settings-import-dialog.png') });
      await page.getByRole('button', { name: 'Replace progress' }).click();
      await page.getByRole('dialog').waitFor({ state: 'detached' });

      const first = await exportProgress(page);
      assert(first.kind === 'progress' && first.schema === 2, 'export envelope wrong');
      assert(first.data.events.length === 3, `expected 3 events, got ${first.data.events.length}`);
      assert(first.data.profile.displayName === 'Priya', 'display name not restored');

      // Erase everything.
      await page.getByRole('button', { name: 'Erase all Ustaad data on this device' }).click();
      const confirm = page.getByRole('dialog').getByRole('button', { name: 'Erase everything' });
      assert(await confirm.isDisabled(), 'erase confirm enabled before typing');
      await page.getByRole('dialog').getByRole('textbox').fill('ERASE');
      await Promise.all([page.waitForURL((u) => !u.pathname.startsWith('/settings')), confirm.click()]);
      await page.goto(`${config.baseUrl}/settings`);
      await page.waitForSelector('[data-testid="storage-info"]');
      const empty = await exportProgress(page);
      assert(empty.data.events.length === 0, `erase left ${empty.data.events.length} events`);

      // Import the earlier export: progress is back.
      await importFile(page, first);
      await page.getByRole('button', { name: 'Replace progress' }).click();
      await page.getByRole('dialog').waitFor({ state: 'detached' });
      const again = await exportProgress(page);
      assert(JSON.stringify(again.data) === JSON.stringify(first.data), 'restored progress differs from the exported file');

      // A file with less progress warns first.
      await importFile(page, { ...FILE, data: { ...FILE.data, events: [] } });
      assert(await page.getByRole('dialog').getByRole('alert').isVisible(), 'no warning for lower progress');
      await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
      const kept = await exportProgress(page);
      assert(kept.data.events.length === 3, 'cancelled import changed progress');

      assert(errors.length === 0, `page errors: ${errors.join('; ')}`);
      await ctx.close();
    }

    // ---- preferences persist across a reload ----
    {
      const { ctx, page, errors } = await newPage(browser, config);
      const radio = (name) => page.getByRole('radio', { name, exact: true });
      await radio('Light').click();
      await radio('1.5×').click();
      await radio('130%').click();
      await radio('Always reduce').click();
      await page.locator('input[name="wiring-difficulty"][value="practice"]').check();
      await page.getByRole('radiogroup', { name: 'Workspace for topics' }).getByRole('radio', { name: 'Advanced' }).click();
      await page.getByLabel('Font size').fill('17');
      await page.getByLabel('Weekly goal').selectOption('5');
      await radio('தமிழ்').click();
      await page.waitForFunction(() => document.documentElement.lang === 'ta');

      // Text size 130% must not cause horizontal overflow.
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      assert(!overflow, 'overflow at 130% text size');

      await page.reload();
      await page.waitForSelector('.u-set');
      const prefs = await page.evaluate(() => JSON.parse(localStorage.getItem('ustaad-prefs-v1')));
      assert(prefs.lang === 'ta-IN', 'language not saved');
      assert(prefs.narration.speed === 1.5, 'speed not saved');
      assert(prefs.textScale === 130, 'text size not saved');
      assert(prefs.reduceMotion === 'reduce', 'motion not saved');
      assert(prefs.wiringDifficulty === 'practice', 'wiring difficulty not saved');
      assert(prefs.workspaceMode === 'advanced', 'workspace mode not saved');
      assert(prefs.editorFontSize === 17, 'editor font size not saved');
      assert((await page.evaluate(() => localStorage.getItem('velxio-theme'))) === 'light', 'theme not saved');
      const html = await page.evaluate(() => ({ ...document.documentElement.dataset, lang: document.documentElement.lang, theme: document.documentElement.getAttribute('data-theme') }));
      assert(html.uText === '130' && html.uMotion === 'reduce' && html.lang === 'ta' && html.theme === 'light', `html state wrong: ${JSON.stringify(html)}`);
      assert((await page.locator('a[href="/about#licences"]').count()) === 1, 'licences link missing');
      assert(errors.length === 0, `page errors: ${errors.join('; ')}`);
      await ctx.close();
    }

    // ---- high-contrast focus ring is applied ----
    {
      const { ctx, page } = await newPage(browser, config);
      await page.getByRole('switch', { name: /High-contrast focus ring/ }).check();
      assert((await page.evaluate(() => document.documentElement.dataset.uFocus)) === 'high', 'focus attribute missing');
      await page.keyboard.press('Tab');
      const ring = await page.evaluate(() => {
        const el = document.activeElement;
        return el ? getComputedStyle(el).outlineWidth : '';
      });
      assert(ring === '3px', `focus outline width is ${ring}`);
      await ctx.close();
    }

    // ---- /about#licences scrolls to the licences ----
    {
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
      const page = await ctx.newPage();
      await page.goto(`${config.baseUrl}/about#licences`);
      await page.waitForSelector('#licences');
      await page.waitForTimeout(300);
      const top = await page.evaluate(() => document.getElementById('licences').getBoundingClientRect().top);
      assert(top >= -5 && top < 400, `licences section not scrolled into view (top ${top})`);
      await ctx.close();
    }

    // ---- screenshots: 1366 and 390, dark and light, en / ta / hi ----
    const shots = [
      ['dark', 'en-IN'], ['dark', 'ta-IN'], ['dark', 'hi-IN'], ['light', 'en-IN'], ['light', 'ta-IN'],
    ];
    for (const [name, vp] of [['1366', { width: 1366, height: 768 }], ['390', { width: 390, height: 844 }]]) {
      for (const [theme, lang] of shots) {
        const { ctx, page, errors } = await newPage(browser, config, vp, { theme, prefs: { lang } });
        await page.evaluate(() => document.fonts.ready);
        const ov = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
        assert(!ov, `horizontal overflow at ${name} ${theme} ${lang}`);
        await page.screenshot({ path: path.join(SHOTS, `settings-${name}-${theme}-${lang}.png`), fullPage: true });
        assert(errors.length === 0, `page errors: ${errors.join('; ')}`);
        await ctx.close();
      }
    }
  } finally {
    await browser.close();
  }
}
