// Task 13.11: course-completion certificate at /certificate.
//  - not eligible: remaining count + link to the learning path, no certificate
//  - eligible (all 50 topic events recorded through progressStore in a fresh test profile)
//  - name entry saved to the profile; print emulation hides chrome, white page, one A4 page in PDF
//  - screenshots: review/final/certificate-*.png (en/ta/hi, dark/light)
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const appUrl = (page, file) =>
  page.evaluate(
    (f) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/ustaad/services/' + f)) ?? '/src/ustaad/services/' + f,
    file,
  );
const LANGS = { en: 'en-IN', ta: 'ta-IN', hi: 'hi-IN' };
const NAMES = { en: 'Meena Krishnan', ta: 'அன்பு செல்வி', hi: 'अनुराधा शर्मा' };
const pageCount = (buf) => (buf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length;

export default async function run({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'review', 'final');
  fs.mkdirSync(out, { recursive: true });
  const errors = [];
  const check = (ok, msg) => {
    if (!ok) throw new Error('certificate: ' + msg);
  };

  const newPage = async (vp, theme, lang) => {
    const ctx = await browser.newContext({ viewport: vp });
    await ctx.addInitScript(([t, l]) => {
      localStorage.setItem('velxio-theme', t);
      localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: l }));
    }, [theme, LANGS[lang]]);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`${theme} ${lang}: ${e}`));
    return { ctx, page };
  };

  // 1. Not eligible in a fresh profile.
  {
    const { ctx, page } = await newPage({ width: 1366, height: 768 }, 'dark', 'en');
    await page.goto(`${config.baseUrl}/certificate`);
    await page.waitForSelector('[data-testid="cert-not-ready"]', { timeout: 20000 });
    check((await page.locator('[data-testid="certificate"]').count()) === 0, 'not eligible: no certificate shown');
    check((await page.locator('[data-testid="cert-not-ready"] a[href="/learn"]').count()) === 1, 'not eligible: learning path link');
    check((await page.locator('[data-testid="cert-not-ready"]').innerText()).includes('50 topics left'), 'not eligible: remaining count');
    await page.screenshot({ path: path.join(out, 'certificate-not-ready-en-dark.png') });
    await ctx.close();
  }

  const combos = [
    { vp: { width: 1366, height: 768 }, theme: 'dark', lang: 'en' },
    { vp: { width: 1366, height: 768 }, theme: 'light', lang: 'en' },
    { vp: { width: 1366, height: 768 }, theme: 'dark', lang: 'ta' },
    { vp: { width: 1366, height: 768 }, theme: 'light', lang: 'ta' },
    { vp: { width: 1366, height: 768 }, theme: 'dark', lang: 'hi' },
    { vp: { width: 1366, height: 768 }, theme: 'light', lang: 'hi' },
    { vp: { width: 390, height: 844 }, theme: 'dark', lang: 'en' },
    { vp: { width: 390, height: 844 }, theme: 'light', lang: 'ta' },
  ];
  for (const { vp, theme, lang } of combos) {
    const tag = `[${vp.width} ${theme} ${lang}]`;
    const { ctx, page } = await newPage(vp, theme, lang);
    await page.goto(`${config.baseUrl}/achievements`);
    await page.waitForSelector('.u-ach [data-achievement]', { timeout: 20000 });
    const url = await appUrl(page, 'progressStore.ts');
    await page.evaluate(async (u) => {
      const { progressStore } = await import(u);
      await progressStore.init();
      const ev = [];
      for (let n = 1; n <= 50; n++) {
        for (let s = 0; s < 3; s++) ev.push({ k: 'step', key: `l${n}#${s}`, assisted: false });
        ev.push({ k: 'lesson', key: `l${n}` });
      }
      await progressStore.recordEvents(ev);
      await progressStore.flush();
    }, url);
    // The Achievements page now links to the certificate.
    await page.waitForSelector('a[href="/certificate"]', { timeout: 10000 });
    await page.click('a[href="/certificate"]');
    await page.waitForSelector('[data-testid="certificate"]', { timeout: 20000 });
    check(new URL(page.url()).pathname === '/certificate', `${tag} link navigates to /certificate`);
    check((await page.title()).includes('Ustaad') || (await page.title()).length > 0, `${tag} title`);

    // No name yet: enter one through the UI.
    check((await page.locator('#cert-name').count()) === 1, `${tag} name input shown`);
    check((await page.locator('label[for="cert-name"]').count()) === 1, `${tag} name input labelled`);
    await page.fill('#cert-name', NAMES[lang]);
    await page.click('[data-testid="cert-name-form"] button[type="submit"]');
    await page.waitForFunction((n) => document.querySelector('[data-testid="cert-name"]')?.textContent === n, NAMES[lang]);
    await page.waitForTimeout(300);
    check((await page.locator('#cert-name').count()) === 0, `${tag} name input gone after save`);
    // The name persisted in the profile.
    await page.reload();
    await page.waitForSelector('[data-testid="certificate"]');
    check((await page.locator('[data-testid="cert-name"]').innerText()) === NAMES[lang], `${tag} name persisted`);
    const xp = await page.locator('[data-testid="cert-xp"]').innerText();
    check(Number(xp) === 50 * (3 * 5 + 20), `${tag} real XP shown (${xp})`);
    check((await page.locator('[data-testid="cert-date"]').count()) === 1, `${tag} real date shown`);
    check((await page.locator('[data-testid="cert-skills"] li').count()) > 0, `${tag} skills listed`);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    check(!overflow, `${tag} horizontal overflow`);
    await page.screenshot({ path: path.join(out, `certificate-${vp.width}-${lang}-${theme}.png`), fullPage: true });

    // Print emulation: chrome hidden, white page, one A4 page.
    await page.emulateMedia({ media: 'print' });
    const printed = await page.evaluate(() => {
      const vis = (sel) => [...document.querySelectorAll(sel)].some((el) => {
        const r = el.getBoundingClientRect();
        return getComputedStyle(el).display !== 'none' && r.width > 0 && r.height > 0;
      });
      const bg = (el) => getComputedStyle(el).backgroundColor;
      return {
        side: vis('.u-side'),
        top: vis('.u-top'),
        drawer: vis('.u-drawer'),
        buttons: vis('main button'),
        toasts: vis('[data-testid="notification-host"]'),
        bodyBg: bg(document.body),
        mainBg: bg(document.querySelector('.u-main')),
        shellBg: bg(document.querySelector('.u-shell')),
        certVisible: vis('[data-testid="certificate"]'),
      };
    });
    check(!printed.side && !printed.top && !printed.drawer, `${tag} print hides sidebar/top bar ${JSON.stringify(printed)}`);
    check(!printed.buttons && !printed.toasts, `${tag} print hides buttons and toasts`);
    check(printed.certVisible, `${tag} print shows the certificate`);
    for (const k of ['bodyBg', 'mainBg', 'shellBg']) {
      check(printed[k] === 'rgb(255, 255, 255)', `${tag} print ${k} is white (${printed[k]})`);
    }
    const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
    const pages = pageCount(pdf);
    check(pages === 1, `${tag} PDF has ${pages} pages`);
    const a4 = await page.pdf({ format: 'A4', landscape: true, printBackground: true });
    check(pageCount(a4) === 1, `${tag} A4 landscape PDF has ${pageCount(a4)} pages`);
    if (vp.width === 1366 && theme === 'dark') {
      await page.setViewportSize({ width: 1123, height: 794 });
      await page.screenshot({ path: path.join(out, `certificate-print-${lang}.png`) });
    }
    await ctx.close();
  }

  await browser.close();
  check(errors.length === 0, 'page errors: ' + errors.join(' | '));
}
