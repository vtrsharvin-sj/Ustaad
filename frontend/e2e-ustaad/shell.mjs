// Task 3.10 check: AppShell screenshots and assertions at 1366x768, 768x1024, 390x844 (dark + light),
// 360x800 overflow, drawer, menus, languages, offline banner. Needs Vite on http://localhost:5173.
import { chromium } from 'playwright';
import config from './playwright.config.mjs';

const browser = await chromium.launch(config.launchOptions);
const errors = [];
const failures = [];
const check = (ok, msg) => { if (!ok) { failures.push(msg); console.log('FAIL', msg); } };
const out = (n) => `e2e-ustaad/out-shell-${n}.png`;

async function open(ctx, path) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`pageerror ${path}: ${e}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console ${path}: ${m.text()}`); });
  await page.goto(`${config.baseUrl}${path}`);
  await page.waitForSelector('.u-shell');
  await page.evaluate(() => document.fonts.ready);
  return page;
}
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);

for (const [vpName, vp] of [['1366', { width: 1366, height: 768 }], ['768', { width: 768, height: 1024 }], ['390', { width: 390, height: 844 }]]) {
  for (const theme of ['dark', 'light']) {
    const ctx = await browser.newContext({ viewport: vp });
    await ctx.addInitScript((t) => localStorage.setItem('velxio-theme', t), theme);
    const page = await open(ctx, '/');
    check(!(await overflow(page)), `overflow / ${vpName} ${theme}`);
    // aria-current on exactly the Dashboard link when a nav is visible
    if (vp.width >= 768) {
      const cur = await page.locator('.u-side a[aria-current="page"]').allInnerTexts();
      check(cur.length === 1, `one aria-current in sidebar at ${vpName} (${cur.length})`);
    }
    await page.screenshot({ path: out(`home-${vpName}-${theme}`) });

    if (vp.width >= 768) {
      await page.goto(`${config.baseUrl}/about`);
      await page.waitForSelector('.u-shell');
      const cur = await page.locator('.u-side a[aria-current="page"]').allInnerTexts();
      check(cur.length === 1 && /About/i.test(cur[0]), `about is current (${cur})`);
      await page.screenshot({ path: out(`about-${vpName}-${theme}`) });
    }
    if (vp.width === 768) {
      await page.getByRole('link', { name: /Dashboard/ }).first().hover();
      await page.waitForSelector('[role="tooltip"]', { timeout: 3000 }).catch(() => check(false, 'rail tooltip'));
      await page.screenshot({ path: out(`rail-tooltip-${theme}`), clip: { x: 0, y: 0, width: 320, height: 420 } });
    }
    if (vp.width === 390) {
      await page.getByRole('button', { name: /open menu/i }).click();
      await page.waitForSelector('[role="dialog"]');
      await page.waitForTimeout(450);
      await page.screenshot({ path: out(`drawer-${theme}`) });
      const focusedInDialog = await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));
      check(focusedInDialog, 'focus inside drawer');
      await page.keyboard.press('Escape');
      await page.waitForSelector('[role="dialog"]', { state: 'detached' });
      const back = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
      check(/menu/i.test(back ?? ''), `focus returned to menu button (${back})`);
    }
    if (vp.width === 1366) {
      await page.getByRole('button', { name: /^Language/ }).click();
      await page.screenshot({ path: out(`lang-menu-${theme}`), clip: { x: 900, y: 0, width: 466, height: 260 } });
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: /^Profile menu/ }).click();
      await page.waitForTimeout(350);
      await page.screenshot({ path: out(`profile-menu-${theme}`), clip: { x: 900, y: 0, width: 466, height: 320 } });
      await page.keyboard.press('Escape');
      // theme toggle flips data-theme
      const before = await page.evaluate(() => document.documentElement.dataset.theme);
      await page.getByRole('button', { name: /Switch to/ }).click();
      const after = await page.evaluate(() => document.documentElement.dataset.theme);
      check(before !== after, 'theme toggle changes theme');
    }
    await ctx.close();
  }
}

// Languages: switch to Tamil and Hindi from the menu (instant, no reload).
{
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await open(ctx, '/');
  for (const [name, lang, nav] of [['தமிழ்', 'ta', 'டாஷ்போர்டு'], ['हिंदी', 'hi', 'डैशबोर्ड']]) {
    await page.getByRole('button', { name: /^(Language|भाषा|மொழி)/ }).click();
    await page.getByRole('menuitemradio', { name }).click();
    await page.waitForFunction((l) => document.documentElement.lang === l, lang);
    check((await page.locator('.u-side').innerText()).includes(nav), `${lang} nav label`);
    await page.screenshot({ path: out(`lang-${lang}`) });
  }
  // keyboard: Tab order starts with skip link, sidebar links reachable
  await ctx.close();
}

// 360px overflow, all shell pages; 404 inside the shell; offline banner.
{
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 } });
  for (const p of ['/', '/about', '/nope-nope']) {
    const page = await open(ctx, p);
    check(!(await overflow(page)), `overflow ${p} at 360`);
    if (p === '/nope-nope') {
      check(await page.getByRole('heading', { name: /page not found/i }).isVisible(), '404 inside shell');
      await page.screenshot({ path: out('404-360') });
    }
    if (p === '/') await page.screenshot({ path: out('home-360') });
    await page.close();
  }
  const page = await open(ctx, '/');
  await ctx.setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await page.waitForSelector('.u-banner', { timeout: 3000 }).catch(() => check(false, 'offline banner'));
  await page.screenshot({ path: out('offline-360') });
  await ctx.close();
}

await browser.close();
console.log('page/console errors:', errors.length ? errors.join('\n') : 'none');
process.exit(failures.length === 0 && errors.length === 0 ? 0 : 1);
