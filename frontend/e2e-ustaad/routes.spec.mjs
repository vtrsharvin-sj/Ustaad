// Task 3.9: Ustaad home, About, Velxio routes and NotFound load with zero page errors.
// Needs the Vite dev server on http://localhost:5173.
const BASE = process.env.USTAAD_BASE_URL ?? 'http://localhost:5173';

export default async function routes({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e}`));
  const assert = (ok, msg) => { if (!ok) throw new Error(`Route check failed: ${msg}`); };

  try {
    await page.goto(`${BASE}/`);
    // A first visit goes to onboarding (task 5.9); skipping saves the defaults and shows the dashboard.
    await page.waitForURL('**/onboarding', { timeout: 30000 });
    await page.locator('.u-onb__top button').click();
    await page.waitForURL((u) => u.pathname === '/', { timeout: 30000 });
    await page.locator('a:visible, button:visible').filter({ hasText: /start topic 1/i }).first().waitFor({ timeout: 30000 });
    await page.goto(`${BASE}/about`);
    await page.getByRole('heading', { name: /about & credits/i }).waitFor({ timeout: 30000 });
    await page.goto(`${BASE}/definitely-not-a-page`);
    await page.getByRole('heading', { name: /page not found/i }).waitFor({ timeout: 30000 });

    for (const path of ['/editor', '/examples', '/example/blink-led']) {
      await page.goto(`${BASE}${path}`);
      await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});
      assert(page.url().includes(path), `${path} stayed on its URL (got ${page.url()})`);
      assert((await page.locator('#root').innerText()).trim().length > 0, `${path} rendered content`);
    }

    // Start Topic 1 from home: opens the lesson workspace for topic 1.
    await page.goto(`${BASE}/`);
    await page.locator('a:visible, button:visible').filter({ hasText: /start topic 1/i }).first().click();
    await page.waitForURL('**/learn/l1*', { timeout: 30000 });
    await page.getByTestId('lesson-workspace').waitFor({ timeout: 45000 });
  } finally {
    await browser.close();
  }
  assert(errors.length === 0, `page errors: ${errors.join(' | ')}`);
}



