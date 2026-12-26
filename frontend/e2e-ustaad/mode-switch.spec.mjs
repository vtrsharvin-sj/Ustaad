// Task 7.6: switching Beginner <-> Advanced keeps code, wires, the running simulation and the mounted editor/canvas.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
export default async function run({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'review', 'phase3');
  fs.mkdirSync(out, { recursive: true });
  const errors = [];
  const check = (ok, msg) => {
    if (!ok) throw new Error('mode-switch: ' + msg);
  };
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(config.baseUrl + '/ustaad-dev/workspace?mode=beginner&lesson=l2&step=1');
  await page.waitForSelector('.app[data-workspace-mode="beginner"]', { timeout: 30000 });
  await page.waitForSelector('.monaco-editor', { timeout: 30000 });
  // Load topic 2 into the workspace (same path the lesson session uses).
  await page.evaluate(async () => {
    const launcher = await import('/src/ustaad/services/lessonLauncher.ts');
    const lessons = await import('/src/ustaad/lessons/index.ts');
    const lesson = lessons.getLesson('l4');
    await launcher.loadLessonIntoWorkspace(lesson);
    // Topic starters have no wires (the learner draws them), so add one to give the check something to compare.
    const { useSimulatorStore } = await import('/src/store/useSimulatorStore.ts');
    const st = useSimulatorStore.getState();
    const ids = st.components.map((c) => c.id);
    st.setWires([{ id: 'w-e2e', start: { componentId: ids[0], pinName: '5V', x: 0, y: 0 }, end: { componentId: ids[1], pinName: '1', x: 0, y: 0 }, waypoints: [], color: 'red' }]);
  });
  await page.waitForTimeout(1500);
  // Mark the mounted nodes so a remount is detectable.
  await page.evaluate(() => {
    for (const sel of ['.editor-wrapper', '[data-ustaad-target="canvas"]', '.monaco-editor']) {
      document.querySelector(sel).__keep = true;
    }
  });
  const snapshot = async () =>
    page.evaluate(async () => {
      const sim = (await import('/src/store/useSimulatorStore.ts')).useSimulatorStore.getState();
      return {
        wires: sim.wires.length,
        components: sim.components.length,
        running: sim.running,
        code: JSON.stringify((await import('/src/store/useEditorStore.ts')).useEditorStore.getState().files.map((f) => [f.name, f.content])),
        kept: ['.editor-wrapper', '[data-ustaad-target="canvas"]', '.monaco-editor'].every(
          (s) => document.querySelector(s)?.__keep === true,
        ),
        mode: document.querySelector('.app')?.getAttribute('data-workspace-mode'),
      };
    });
  const before = await snapshot();
  check(before.components > 1, 'topic circuit did not load');
  check(before.wires > 0, 'no wires to compare');
  check(before.code.length > 40, 'code did not load');
  await page.screenshot({ path: path.join(out, 'mode-switch-1-beginner.png') });
  // Start the simulation with the beginner toolbar's Run button.
  await page.locator('[data-ustaad-beginner-toolbar] [data-ustaad-target="run"]').click();
  await page.evaluate(async () => {
    const { useSimulatorStore } = await import('/src/store/useSimulatorStore.ts');
    for (let i = 0; i < 240 && !useSimulatorStore.getState().running; i++) await new Promise((r) => setTimeout(r, 250));
  });
  const running = await snapshot();
  check(running.running, 'simulation did not start');
  const group = page.getByRole('radiogroup').first();
  await group.getByRole('radio').nth(1).click();
  await page.waitForSelector('.app[data-workspace-mode="advanced"]');
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(out, 'mode-switch-2-advanced.png') });
  const adv = await snapshot();
  check(adv.mode === 'advanced', 'mode did not change');
  check(adv.kept, 'editor/canvas remounted on switch to advanced');
  check(adv.code === before.code, 'code changed switching to advanced');
  check(adv.wires === before.wires && adv.components === before.components, 'wires/components changed');
  check(adv.running, 'simulation stopped on switch to advanced');
  await group.getByRole('radio').nth(0).click();
  await page.waitForSelector('.app[data-workspace-mode="beginner"]');
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(out, 'mode-switch-3-back-beginner.png') });
  const back = await snapshot();
  check(back.kept, 'editor/canvas remounted on switch back');
  check(back.code === before.code && back.wires === before.wires, 'code/wires changed after round trip');
  check(back.running, 'simulation stopped after round trip');
  // Persisted: reload keeps the last chosen mode (without ?mode seeding).
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('ustaad-prefs-v1')).workspaceMode);
  check(stored === 'beginner', 'prefs not persisted');
  // Mobile screenshot of the switch.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(out, 'mode-switch-4-mobile.png') });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(overflow <= 0, 'horizontal overflow at 390px: ' + overflow);
  await browser.close();
  check(errors.length === 0, 'page errors: ' + errors.join(' | '));
  console.log('mode-switch OK', JSON.stringify({ wires: before.wires, components: before.components }));
}






