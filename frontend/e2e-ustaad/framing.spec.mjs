// Task 9.16: the circuit is framed in the canvas at topic start, manual zoom is respected, Fit restores.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const TOPICS = ['l2', 'l24', 'l28', 'l44'];
const VIEWPORTS = [
  { w: 1366, h: 768 },
  { w: 390, h: 844 },
];
const MIN_MARGIN = 4; // px between any part and the canvas edge
// Share of the canvas the circuit's bounding box covers. A wide circuit in a portrait phone canvas is limited by
// its aspect ratio (it already spans the full width), so the phone floor is lower.
const MIN_OCCUPANCY = { 1366: 0.35, 390: 0.3 };

// Rectangles of every board and part, the canvas rect and the current zoom.
const measure = () => {
  const canvas = document.querySelector('.canvas-content');
  const world = canvas.querySelector('.canvas-world');
  const c = canvas.getBoundingClientRect();
  const m = new DOMMatrixReadOnly(getComputedStyle(world).transform);
  const rects = [...canvas.querySelectorAll('[data-board-id], [data-component-id]')]
    .map((e) => e.getBoundingClientRect())
    .filter((r) => r.width > 1 && r.height > 1);
  const x1 = Math.min(...rects.map((r) => r.left));
  const y1 = Math.min(...rects.map((r) => r.top));
  const x2 = Math.max(...rects.map((r) => r.right));
  const y2 = Math.max(...rects.map((r) => r.bottom));
  return {
    zoom: m.a,
    n: rects.length,
    left: x1 - c.left,
    top: y1 - c.top,
    right: c.right - x2,
    bottom: c.bottom - y2,
    occupancy: ((x2 - x1) * (y2 - y1)) / (c.width * c.height),
    canvas: { w: Math.round(c.width), h: Math.round(c.height) },
  };
};

export default async function run({ chromium, config }) {
  const browser = await chromium.launch(config.launchOptions);
  const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'review', 'final');
  fs.mkdirSync(out, { recursive: true });
  const errors = [];
  const report = [];
  const check = (ok, msg) => {
    if (!ok) throw new Error('framing: ' + msg);
  };
  for (const vp of VIEWPORTS) {
    const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h } });
    await ctx.addInitScript(() => localStorage.setItem('velxio-theme', 'dark'));
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(String(e)));
    for (const id of TOPICS) {
      await page.goto(`${config.baseUrl}/learn/${id}`);
      await page.waitForSelector('.canvas-content [data-component-id], .canvas-content [data-board-id]', { state: 'attached', timeout: 40000 });
      await page.waitForTimeout(2000);
      // Phone layout shows one area at a time: open the circuit tab (the canvas is hidden, 0x0, until then).
      const tab = page.getByRole('tab', { name: /circuit/i });
      if (await tab.count()) {
        await tab.first().click();
      }
      await page.waitForTimeout(2000);
      const m = await page.evaluate(measure);
      check(m.n > 0 && m.canvas.w > 0, ` ${vp.w}: no parts measured (canvas ${m.canvas.w}x${m.canvas.h})`);
      report.push(`${vp.w}x${vp.h} ${id}: zoom ${m.zoom.toFixed(2)} parts ${m.n} margins L${Math.round(m.left)} T${Math.round(m.top)} R${Math.round(m.right)} B${Math.round(m.bottom)} occupancy ${(m.occupancy * 100).toFixed(0)}% canvas ${m.canvas.w}x${m.canvas.h}`);
      check(m.left >= MIN_MARGIN && m.top >= MIN_MARGIN && m.right >= MIN_MARGIN && m.bottom >= MIN_MARGIN, `${id} ${vp.w}: parts outside canvas margins: ${report.at(-1)}`);
      // A wide circuit in a tall phone canvas cannot reach the area target; it is framed well when it fills
      // the limiting axis (side margins within 3 x MIN_MARGIN).
      const axisFilled = m.left + m.right <= 6 * MIN_MARGIN || m.top + m.bottom <= 6 * MIN_MARGIN;
      check(m.occupancy >= MIN_OCCUPANCY[vp.w] || axisFilled, `${id} ${vp.w}: occupancy ${m.occupancy.toFixed(2)} < ${MIN_OCCUPANCY[vp.w]}: ${report.at(-1)}`);
      await page.screenshot({ path: path.join(out, `framing-${id}-${vp.w}.png`) });

      if (id === 'l2') {
        // Manual zoom is respected after a resize.
        const box = await page.locator('.canvas-content').boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.wheel(0, -300);
        await page.waitForTimeout(300);
        const zoomed = (await page.evaluate(measure)).zoom;
        check(zoomed > m.zoom, 'wheel did not zoom in');
        await page.setViewportSize({ width: vp.w - 80, height: vp.h - 60 });
        await page.waitForTimeout(1500);
        const after = (await page.evaluate(measure)).zoom;
        check(Math.abs(after - zoomed) < 1e-6, `manual zoom changed on resize: ${zoomed} -> ${after}`);
        report.push(`  manual zoom ${zoomed.toFixed(2)} kept after resize (${after.toFixed(2)})`);
        // Fit restores framing.
        const fit = page.getByRole('button', { name: /fit/i }).first();
        await fit.click();
        await page.waitForTimeout(500);
        const f = await page.evaluate(measure);
        report.push(`  after Fit: zoom ${f.zoom.toFixed(2)} margins L${Math.round(f.left)} T${Math.round(f.top)} R${Math.round(f.right)} B${Math.round(f.bottom)} occupancy ${(f.occupancy * 100).toFixed(0)}%`);
        check(f.left >= MIN_MARGIN && f.top >= MIN_MARGIN && f.right >= MIN_MARGIN && f.bottom >= MIN_MARGIN, 'Fit left parts outside the margins');
        // The compact phone toolbar leaves a taller canvas. A wide circuit
        // cannot fill more area than an aspect-preserving fit allows.
        const width = f.canvas.w - f.left - f.right;
        const height = f.canvas.h - f.top - f.bottom;
        const scale = Math.min((f.canvas.w - 2 * MIN_MARGIN) / width, (f.canvas.h - 2 * MIN_MARGIN) / height);
        const maxArea = f.occupancy * scale ** 2;
        const required = MIN_OCCUPANCY[vp.w] - 0.02;
        const limited = maxArea < required && scale <= 1.05 && Math.min(f.left + f.right, f.top + f.bottom) <= 6 * MIN_MARGIN;
        check(f.occupancy >= required || limited, 'Fit occupancy too small: ' + report.at(-1) + ', max ' + maxArea);
        // Auto framing follows a later resize again once Fit cleared the manual flag.
        await page.setViewportSize({ width: vp.w, height: vp.h });
        await page.waitForTimeout(1500);
        const g = await page.evaluate(measure);
        check(g.left >= MIN_MARGIN && g.top >= MIN_MARGIN && g.right >= MIN_MARGIN && g.bottom >= MIN_MARGIN, 'resize after Fit left parts outside the margins');
        report.push(`  after resize back: zoom ${g.zoom.toFixed(2)} occupancy ${(g.occupancy * 100).toFixed(0)}%`);
      }
    }
    await ctx.close();
  }
  await browser.close();
  console.log(report.join('\n'));
  check(errors.length === 0, 'page errors: ' + errors.join(' | '));
}
