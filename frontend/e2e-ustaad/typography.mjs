// Task 3.2 check: type specimen renders en/hi/ta with self-hosted fonts only.
// Needs the Vite dev server (default http://localhost:5173).
import { chromium } from 'playwright';
import config from './playwright.config.mjs';

const browser = await chromium.launch(config.launchOptions);
const page = await browser.newPage({ viewport: { width: 1000, height: 900 } });
const external = [];
const fontReqs = [];
page.on('request', (r) => {
  const u = new URL(r.url());
  if (u.origin !== config.baseUrl) external.push(r.url());
  if (/\.woff2?$/.test(u.pathname)) fontReqs.push(u.pathname);
});
await page.goto(`${config.baseUrl}/ustaad-dev/type-specimen.html`);
await page.evaluate(() => document.fonts.ready);
let ok = true;
for (const lang of ['en', 'hi', 'ta']) {
  const r = await page.evaluate((l) => {
    const s = document.getElementById(l);
    const body = s.querySelector('.u-body');
    const btn = s.querySelector('button');
    const cs = getComputedStyle(body);
    return {
      family: cs.fontFamily.split(',')[0],
      lh: parseFloat(cs.lineHeight) / parseFloat(cs.fontSize),
      btnClipped: btn.scrollHeight > btn.clientHeight + 1,
      btnFont: getComputedStyle(btn).fontFamily.split(',')[0],
    };
  }, lang);
  const pass = !r.btnClipped && r.btnFont === r.family && (lang === 'en' || r.lh >= 1.7);
  ok = ok && pass;
  console.log(pass ? 'PASS' : 'FAIL', lang, JSON.stringify(r));
  await page.locator(`#${lang}`).screenshot({ path: `e2e-ustaad/out-type-${lang}.png` });
}
const loaded = await page.evaluate(() =>
  [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family));
console.log('loaded faces:', loaded.join(', '));
console.log('font requests:', [...new Set(fontReqs)].join(', '));
const noThird = external.length === 0;
ok = ok && noThird && loaded.includes('Ustaad Devanagari') && loaded.includes('Ustaad Tamil');
console.log(noThird ? 'PASS' : 'FAIL', 'no third-party requests', external.join(', '));
await browser.close();
process.exit(ok ? 0 : 1);
