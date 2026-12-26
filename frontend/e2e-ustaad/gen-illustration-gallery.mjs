// Dev tool: renders every illustration and avatar state to a static HTML page
// (dark and light panels) and screenshots it. Run: node e2e-ustaad/gen-illustration-gallery.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { chromium } from 'playwright';
import config from './playwright.config.mjs';

const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const { ILLUSTRATIONS } = await vite.ssrLoadModule('/src/ustaad/design/illustrations/index.ts');
const { Avatar } = await vite.ssrLoadModule('/src/ustaad/design/Avatar.tsx');

const tokens = readFileSync('src/ustaad/design/tokens.css', 'utf8');
const avatarCss = readFileSync('src/ustaad/design/avatar.css', 'utf8');
const scoped = tokens
  .replace(/:root\[data-theme='light'\]/g, '.light')
  .replace(/(^|\n):root\s*\{/g, '$1.dark {');
const ids = Object.keys(ILLUSTRATIONS);
const states = ['idle', 'thinking', 'happy', 'concerned'];

function panel(theme) {
  const ills = ids
    .map((id) => `<figure>${renderToStaticMarkup(createElement(ILLUSTRATIONS[id], { size: 160 }))}<figcaption>${id}</figcaption></figure>`)
    .join('');
  const small = ids.map((id) => renderToStaticMarkup(createElement(ILLUSTRATIONS[id], { size: 40 }))).join('');
  const av = states
    .map((s) => `<figure>${renderToStaticMarkup(createElement(Avatar, { size: 120, state: s }))}<figcaption>${s}</figcaption></figure>`)
    .join('');
  const avSmall = renderToStaticMarkup(createElement(Avatar, { size: 32 }));
  return `<section class="${theme}"><div class="grid">${ills}</div><div class="row">${small}</div><div class="grid">${av}</div><div class="row">${avSmall}</div></section>`;
}

const html = `<!doctype html><meta charset="utf-8"><style>
${scoped}
${avatarCss}
body{margin:0;display:flex;font-family:Inter,system-ui,sans-serif}
section{padding:20px;width:1000px;background:var(--u-surface);color:var(--u-text)}
.grid{display:grid;grid-template-columns:repeat(5,1fr);gap:14px;margin-bottom:14px}
figure{margin:0;text-align:center;background:var(--u-bg);border:1px solid var(--u-border);border-radius:16px;padding:10px}
figcaption{font-size:12px;color:var(--u-text-muted)}
.row{display:flex;gap:10px;margin-bottom:14px}
</style>${panel('dark')}${panel('light')}`;

mkdirSync('public/ustaad-dev', { recursive: true });
writeFileSync('public/ustaad-dev/illustrations.html', html);
const browser = await chromium.launch(config.launchOptions);
const page = await browser.newPage({ viewport: { width: 2100, height: 900 }, deviceScaleFactor: 1.5 });
await page.setContent(html);
mkdirSync('e2e-ustaad/review/refinement', { recursive: true });
await page.screenshot({ path: 'e2e-ustaad/review/refinement/illustrations-gallery.png', fullPage: true });
for (const theme of ['dark', 'light']) {
  await page.locator('section.' + theme).screenshot({ path: `e2e-ustaad/review/refinement/illustrations-${theme}.png` });
}
await browser.close();
await vite.close();
console.log('ok');
