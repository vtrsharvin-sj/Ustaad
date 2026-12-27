// Task 1.15 smoke test: lesson 1 starts, survives a reload on the same step, a fast switch
// 1 -> 2 shows only lesson 2, and the page never throws (including the createPortal error).
export default async function smoke({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e}`));
  page.on('console', (m) => {
    if (m.type() === 'error' && /createPortal/.test(m.text())) errors.push(`console: ${m.text()}`);
  });

  const assert = (ok, msg) => { if (!ok) throw new Error(`Smoke check failed: ${msg}`); };

  const closeStarter = async () => {
    const overlay = page.locator('.new-project-overlay').first();
    if (await overlay.waitFor({ timeout: 8000 }).then(() => true, () => false)) {
      await page.keyboard.press('Escape');
      await overlay.waitFor({ state: 'detached', timeout: 5000 });
    }
  };
  const openPage = async () => {
    await page.waitForSelector('.ustaad-dock, .ustaad-toggle-btn', { timeout: 30000 });
    await closeStarter();
  };
  const pickLesson = async (num) => {
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('ustaad:open-picker')));
    await page.getByRole('button', { name: new RegExp(`^Module ${Math.ceil(num / 10)}`) }).click();
    const cb = page.getByRole('checkbox');
    if (!(await cb.isChecked())) await cb.check();
    await page.locator('button', { hasText: new RegExp(`^T${num}(?:Uno|Nano|Mega|ESP32|Pico)`) }).first().click();
  };
  const title = () => page.locator('.ustaad-topic-title').first().innerText();
  const stepCount = () => page.locator('.ustaad-step-count').first().innerText();

  try {
    await page.goto(`${config.baseUrl}/editor`, { waitUntil: 'load' });
    await openPage();

    await pickLesson(1);
    await page.waitForSelector('.ustaad-step-card', { timeout: 60000 });
    assert((await page.locator('.ustaad-welcome').count()) === 0, 'welcome screen shown after starting lesson 1');
    assert((await title()).includes('Topic 1'), 'lesson 1 title not shown');

    // Move to step 2, reload, expect the same step.
    // Previewing never completes the step; it only navigates.
    await page.getByTestId('next-step').click();
    await page.waitForFunction(() => document.querySelector('.ustaad-step-count')?.textContent?.includes('Step 2'));
    await page.reload({ waitUntil: 'load' });
    await openPage();
    await page.waitForSelector('.ustaad-step-count', { timeout: 15000 });
    assert((await stepCount()).includes('Step 2'), `reload did not resume step 2 (got "${await stepCount()}")`);
    assert((await title()).includes('Topic 1'), 'reload did not resume lesson 1');
    assert((await page.locator('.ustaad-welcome').count()) === 0, 'welcome shown after reload');

    // Fast switch 1 -> 2: only lesson 2 may remain.
    await pickLesson(1);
    await pickLesson(2);
    await page.waitForFunction(
      () => document.querySelector('.ustaad-topic-title')?.textContent?.includes('Topic 2'),
      null,
      { timeout: 30000 },
    );
    await page.waitForTimeout(3000); // a stale lesson-1 load would land here
    const t = (await title()).replace(/\s+/g, ' ');
    assert(t.includes('Topic 2') && !t.includes('Topic 1'), `fast switch ended on "${t}"`);
    assert((await page.locator('.ustaad-topic-title').count()) === 1, 'more than one lesson title visible');

    assert(errors.length === 0, `page errors: ${errors.slice(0, 3).join(' | ')}`);
  } finally {
    await browser.close();
  }
}

