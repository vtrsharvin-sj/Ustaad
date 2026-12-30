// Render the Ustaad share card with the same browser renderer used for the app icons.
// Run npm run generate:og-image from frontend/ after changing public/og-image.svg.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(new URL('../frontend/package.json', import.meta.url));
const { chromium } = require('playwright');
const card = new URL('../frontend/public/og-image.svg', import.meta.url);
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.goto(card.href);
  await page.screenshot({ path: fileURLToPath(new URL('og-image.png', card)) });
} finally {
  await browser.close();
}
