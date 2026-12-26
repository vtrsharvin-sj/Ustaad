// Checkpoint 4: review screenshots into e2e-ustaad/review/phase1. Needs Vite on :5173.
import { chromium } from 'playwright';
import fs from 'node:fs';
import config from './playwright.config.mjs';

const dir = 'e2e-ustaad/review/phase1';
fs.mkdirSync(dir, { recursive: true });
const browser = await chromium.launch(config.launchOptions);
const errors = [];
const problems = [];
const VPS = { 1920: [1920, 1080], 1366: [1366, 768], 768: [768, 1024], 390: [390, 844] };
const PAGES = { gallery: '/ustaad-dev/components', home: '/', about: '/about', notfound: '/nope-nope', editor: '/editor' };

for (const lang of ['en-IN', 'hi-IN', 'ta-IN']) {
  for (const [vk, [w, h]] of Object.entries(VPS)) {
    if (lang !== 'en-IN' && vk !== '1366' && vk !== '390') continue;
    for (const theme of ['dark', 'light']) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h } });
      await ctx.addInitScript(([t, l]) => {
        localStorage.setItem('velxio-theme', t);
        localStorage.setItem('ustaad-prefs-v1', JSON.stringify({ lang: l }));
      }, [theme, lang]);
      for (const [name, path] of Object.entries(PAGES)) {
        if (name === 'editor' && (lang !== 'en-IN' || vk !== '1366')) continue;
        const page = await ctx.newPage();
        const tag = `${name}-${vk}-${theme}-${lang}`;
        page.on('pageerror', (e) => errors.push(`${tag}: pageerror ${e}`));
        page.on('console', (m) => { if (m.type() === 'error') errors.push(`${tag}: ${m.text().slice(0, 200)}`); });
        await page.goto(config.baseUrl + path, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(name === 'editor' ? 3500 : 900);
        await page.evaluate(() => document.fonts.ready);
        if (name !== 'editor' && await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)) problems.push(`overflow ${tag}`);
        await page.screenshot({ path: `${dir}/${tag}.png`, fullPage: name === 'gallery' });
        if (name === 'home' && vk === '390') {
          await page.getByRole('button', { name: /menu|मेन्यू|மெனு/i }).first().click().catch(() => problems.push('no menu btn ' + tag));
          await page.waitForTimeout(500);
          await page.screenshot({ path: `${dir}/drawer-${vk}-${theme}-${lang}.png` });
        }
        if (name === 'home' && vk === '768') {
          await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
          await page.screenshot({ path: `${dir}/rail-focus-${vk}-${theme}-${lang}.png`, clip: { x: 0, y: 0, width: 400, height: 500 } });
        }
        await page.close();
      }
      await ctx.close();
    }
  }
}
await browser.close();
console.log('problems:', problems.join('\n') || 'none');
console.log('errors:', errors.join('\n') || 'none');
