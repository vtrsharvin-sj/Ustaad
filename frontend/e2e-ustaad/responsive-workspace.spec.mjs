// Task 7.9: responsive workspace.
//  - 768x1024, 390x844, 360x800: no horizontal overflow; below 768px a Canvas / Code / Tutor / Console tab bar
//    reaches all four areas; the tutor tab shows a badge dot on a new tutor message; focus mode toggles
//  - 1366x768: topic-kind layouts (l41 theory, l2 practical, l4 programming, l10 assessment)
//  - screenshots: review/phase3/responsive-*.png and topickind-*.png
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export default async function run({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'review', 'phase3');
  fs.mkdirSync(out, { recursive: true });
  const errors = [];
  const check = (ok, msg) => {
    if (!ok) throw new Error('responsive-workspace: ' + msg);
  };

  const open = async (viewport, url) => {
    const ctx = await browser.newContext({ viewport });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`${url}: ${e}`));
    await page.goto(config.baseUrl + url);
    await page.waitForSelector('[data-testid="lesson-workspace"] [data-testid="workspace-topbar"]', { timeout: 45000 });
    await page.waitForFunction(() => window.__velxioStores?.useSimulatorStore.getState().boards.length > 0, null, { timeout: 45000 });
    await page.waitForTimeout(1500);
    return { ctx, page };
  };
  const overflow = (page) =>
    page.evaluate(() => ({
      doc: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      lw: (() => {
        const e = document.querySelector('.u-lw');
        return e ? e.scrollWidth - e.clientWidth : 0;
      })(),
    }));
  const stepOf = (page, id, type) =>
    page.evaluate(
      async ([lid, t]) => {
        const m = await import('/src/ustaad/lessons/index.ts');
        return m.getLesson(lid).steps.findIndex((s) => s.type === t);
      },
      [id, type],
    );

  // ---- phone and tablet -------------------------------------------------------------------------------
  for (const vp of [
    { name: '768x1024', width: 768, height: 1024 },
    { name: '390x844', width: 390, height: 844 },
    { name: '360x800', width: 360, height: 800 },
  ]) {
    const phone = vp.width < 768;
    const { ctx, page } = await open({ width: vp.width, height: vp.height }, '/learn/l4');
    const tag = `[${vp.name}] `;
    let o = await overflow(page);
    check(o.doc <= 0 && o.lw <= 0, tag + `horizontal overflow ${JSON.stringify(o)}`);

    if (phone) {
      const tabs = page.locator('[data-testid="mobile-tabs"] [role="tab"]');
      check((await tabs.count()) === 4, tag + 'expected 4 tabs');
      check((await page.locator('.mobile-tab-bar').count()) === 0, tag + 'Velxio tab bar still present');
      const active = () => page.locator('[role="tab"][aria-selected="true"]').getAttribute('data-tab');
      check((await active()) === 'code', tag + 'programming topic should open on Code, got ' + (await active()));

      // Tab bar is in the thumb zone: its bottom edge is the viewport bottom, targets >= 44px.
      const box = await page.locator('[data-testid="mobile-tabs"]').boundingBox();
      check(Math.abs(box.y + box.height - vp.height) <= 1, tag + 'tab bar not at the bottom');
      for (let i = 0; i < 4; i++) {
        const b = await tabs.nth(i).boundingBox();
        check(b.height >= 44 && b.width >= 44, tag + `tab ${i} smaller than 44px`);
      }

      const area = {
        canvas: '[data-ustaad-target="canvas"]',
        code: '[data-ustaad-target="editor"]',
        tutor: '.ustaad-panel',
        console: '.u-console-slot',
      };
      for (const tab of ['canvas', 'code', 'tutor', 'console']) {
        await page.locator(`[role="tab"][data-tab="${tab}"]`).click();
        await page.waitForTimeout(500);
        check(await page.locator(area[tab]).first().isVisible(), tag + `${tab} area not visible`);
        for (const other of Object.keys(area)) {
          if (other !== tab && other !== 'console' && tab !== 'console') {
            check(!(await page.locator(area[other]).first().isVisible()), tag + `${other} visible on ${tab} tab`);
          }
        }
        o = await overflow(page);
        check(o.doc <= 0 && o.lw <= 0, tag + `overflow on ${tab} tab ${JSON.stringify(o)}`);
        await page.screenshot({ path: path.join(out, `responsive-${vp.name}-${tab}.png`) });
      }

      // Badge: a tutor message while another tab is active; opening the tutor clears it.
      await page.locator('[role="tab"][data-tab="canvas"]').click();
      check((await page.locator('[data-testid="tutor-badge"]').count()) === 0, tag + 'badge before any message');
      await page.evaluate(() => window.dispatchEvent(new Event('ustaad:tutor-message')));
      check((await page.locator('[data-testid="tutor-badge"]').count()) === 1, tag + 'badge missing after message');
      await page.screenshot({ path: path.join(out, `responsive-${vp.name}-badge.png`) });
      await page.locator('[role="tab"][data-tab="tutor"]').click();
      check((await page.locator('[data-testid="tutor-badge"]').count()) === 0, tag + 'badge not cleared');

      // Keyboard: arrow moves and selects.
      await page.locator('[role="tab"][aria-selected="true"]').focus();
      await page.keyboard.press('Home');
      check((await active()) === 'canvas', tag + 'Home did not select Canvas');
      await page.keyboard.press('ArrowRight');
      check((await active()) === 'code', tag + 'ArrowRight did not select Code');

      // Focus mode lives in the settings menu on a phone.
      await page.locator('[data-testid="workspace-topbar"]').getByRole('button', { name: /settings/i }).click();
      await page.getByRole('menuitem', { name: /focus mode/i }).click();
      check((await page.locator('.uws[data-focus]').count()) === 1, tag + 'focus mode did not turn on');
      check((await page.locator('.u-ws__meta').count()) === 0, tag + 'second header line still shown in focus mode');
      await page.screenshot({ path: path.join(out, `responsive-${vp.name}-focus.png`) });
      await page.locator('[data-testid="workspace-topbar"]').getByRole('button', { name: /settings/i }).click();
      await page.getByRole('menuitem', { name: /exit focus mode/i }).click();
      check((await page.locator('.uws[data-focus]').count()) === 0, tag + 'focus mode did not turn off');
    } else {
      check((await page.locator('[data-testid="mobile-tabs"]').count()) === 0, tag + 'tab bar on tablet');
      check(await page.locator('[data-ustaad-target="tutor"]').isVisible(), tag + 'tutor hidden on tablet');
      check(await page.locator('[data-ustaad-target="canvas"]').isVisible(), tag + 'canvas hidden on tablet');
      await page.screenshot({ path: path.join(out, `responsive-${vp.name}-default.png`) });

      const focus = page.locator('[data-testid="focus-toggle"]');
      check(await focus.isVisible(), tag + 'focus toggle missing');
      check((await page.locator('.u-ws__meta').count()) === 1, tag + 'meta line missing before focus mode');
      await focus.click();
      check((await page.locator('.uws[data-focus]').count()) === 1, tag + 'focus mode did not turn on');
      check((await page.locator('.u-ws__meta').count()) === 0, tag + 'meta line shown in focus mode');
      check((await focus.getAttribute('aria-pressed')) === 'true', tag + 'focus aria-pressed');
      await page.screenshot({ path: path.join(out, `responsive-${vp.name}-focus.png`) });
      // Focus mode survives a reload within the session.
      await page.reload();
      await page.waitForSelector('[data-testid="workspace-topbar"]', { timeout: 45000 });
      check((await page.locator('.uws[data-focus]').count()) === 1, tag + 'focus mode lost on reload');
      await page.locator('[data-testid="focus-toggle"]').click();
      check((await page.locator('.uws[data-focus]').count()) === 0, tag + 'focus mode did not turn off');

      const fs = page.locator('[data-testid="fullscreen-toggle"]');
      const supported = await page.evaluate(() => document.fullscreenEnabled === true);
      check((await fs.count()) === (supported ? 1 : 0), tag + 'fullscreen control must match browser support');
      if (supported) {
        await fs.click();
        await page.waitForTimeout(500);
        const on = await page.evaluate(() => !!document.fullscreenElement);
        console.log(tag + 'fullscreen entered:', on);
        if (on) {
          check((await page.locator('[data-testid="fullscreen-toggle"]').getAttribute('aria-pressed')) === 'true', tag + 'fullscreen aria-pressed');
          await page.locator('[data-testid="fullscreen-toggle"]').click();
          await page.waitForTimeout(300);
        }
      }
    }
    await ctx.close();
  }

  // ---- topic kinds at 1366x768 -----------------------------------------------------------------------
  const kinds = [
    { id: 'l41', kind: 'theory', step: 0 },
    { id: 'l2', kind: 'practical', step: 1 },
    { id: 'l4', kind: 'programming', step: 'code' },
    { id: 'l10', kind: 'assessment', step: 0 },
  ];
  for (const k of kinds) {
    let step = k.step;
    if (step === 'code') {
      const probe = await open({ width: 1366, height: 768 }, `/learn/${k.id}`);
      step = await stepOf(probe.page, k.id, 'code');
      await probe.ctx.close();
    }
    const { ctx, page } = await open({ width: 1366, height: 768 }, `/learn/${k.id}?step=${step}`);
    const tag = `[${k.id} ${k.kind}] `;
    check((await page.locator('.u-lw').getAttribute('data-topic-kind')) === k.kind, tag + 'topic kind attribute');
    const w = (sel) => page.locator(sel).first().boundingBox().then((b) => (b && (await_vis(b)) ? b.width : 0));
    const await_vis = (b) => b.width > 0 && b.height > 0;
    const tutor = await w('[data-ustaad-target="tutor"]');
    const canvas = await page.locator('[data-ustaad-target="canvas"]').first().isVisible() ? await w('[data-ustaad-target="canvas"]') : 0;
    const editorVisible = await page.locator('[data-ustaad-target="editor"]').first().isVisible();
    console.log(`${tag}tutor=${tutor} canvas=${canvas} editor=${editorVisible}`);
    if (k.kind === 'theory' || k.kind === 'assessment') {
      check(tutor >= 500, tag + `tutor should be wide (got ${tutor})`);
      check(!editorVisible, tag + 'editor should be hidden');
    }
    if (k.kind === 'theory') {
      check(await page.locator('[data-testid="step-illustration"]').first().isVisible(), tag + 'illustration missing on the theory step');
    }
    if (k.kind === 'practical') {
      check(!editorVisible, tag + 'editor should be hidden');
      check(canvas > tutor * 2, tag + `canvas should dominate (canvas ${canvas}, tutor ${tutor})`);
    }
    if (k.kind === 'programming') {
      check(editorVisible && canvas > 0, tag + 'editor and canvas should both be visible');
    }
    const o = await overflow(page);
    check(o.doc <= 0 && o.lw <= 0, tag + `overflow ${JSON.stringify(o)}`);
    await page.screenshot({ path: path.join(out, `topickind-${k.kind}-${k.id}.png`) });
    await ctx.close();
  }

  await browser.close();
  check(errors.length === 0, 'page errors: ' + errors.join(' | '));
  console.log('responsive-workspace OK');
}
