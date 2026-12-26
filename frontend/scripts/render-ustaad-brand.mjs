// Renders public/favicon.svg to PNGs with Playwright, plus a review sheet.
// Usage: node scripts/render-ustaad-brand.mjs [reviewDir]
import { chromium } from 'playwright';
import { readFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const svg = readFileSync(path.join(root, 'public/favicon.svg'), 'utf8');
const review = path.resolve(process.argv[2] ?? path.join(root, 'test-results/brand'));
mkdirSync(review, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });

async function shot(size, file, bg = 'transparent') {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<body style="margin:0;background:${bg}">${svg.replace('<svg ', `<svg style="display:block" width="${size}" height="${size}" `)}</body>`,
  );
  await page.screenshot({ path: file, omitBackground: bg === 'transparent' });
}

await shot(32, path.join(root, 'public/favicon-32.png'));
await shot(32, path.join(root, 'public/favicon-32x32.png'));
await shot(16, path.join(root, 'public/favicon-16x16.png'));
await shot(192, path.join(root, 'public/android-chrome-192.png'));
await shot(512, path.join(root, 'public/android-chrome-512.png'));
await shot(180, path.join(root, 'public/apple-touch-icon.png'));

// Review sheet: icon at 16/32/64/160 on dark and light backgrounds, plus the
// bare mark (no tile) on both, and the full logo.
const sizes = [16, 32, 64, 160];
const mark = svg.replace(/<rect[^>]*\/>/, '');
const row = (bg, fg, tile) =>
  `<div style="background:${bg};padding:24px;display:flex;gap:28px;align-items:center">` +
  sizes.map((s) => `<div style="width:${s}px;height:${s}px">${(tile ? svg : mark).replace('<svg ', `<svg width="${s}" height="${s}" `)}</div>`).join('') +
  (tile
    ? ''
    : `<div style="display:flex;align-items:center;gap:10px"><div style="width:48px;height:48px">${mark.replace('<svg ', '<svg width="48" height="48" ')}</div><span style="font:700 34px Inter,system-ui,sans-serif;letter-spacing:-0.02em;color:${fg}">Ustaad</span></div>`) +
  `</div>`;
await page.setViewportSize({ width: 760, height: 560 });
await page.setContent(
  `<body style="margin:0">${row('#0B1020', '#E8EDF7', true)}${row('#F7F9FC', '#0E1525', true)}${row('#0B1020', '#E8EDF7', false)}${row('#F7F9FC', '#0E1525', false)}</body>`,
);
await page.screenshot({ path: path.join(review, 'sheet.png') });
// 4x zoom of the small sizes to judge pixel legibility.
const zoom = await browser.newPage({ deviceScaleFactor: 6 });
await zoom.setViewportSize({ width: 200, height: 70 });
await zoom.setContent(
  `<body style="margin:0;display:flex;gap:12px;padding:10px;background:#0B1020">${[16, 32].map((s) => svg.replace('<svg ', `<svg width="${s}" height="${s}" `)).join('')}</body>`,
);
await zoom.screenshot({ path: path.join(review, 'small.png') });
await browser.close();
console.log('rendered', review);

