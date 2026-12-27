// Applies circuit framing (task 9.16) to Velxio's canvas: gathers what the circuit occupies from the
// rendered elements (falling back to the stores), frames it, and decides when to frame again on its own.
// The canvas exposes its view through lib/canvasView.ts; /editor never loads this module's controller.
import { getCanvasViewApi, onManualCanvasView } from '../../lib/canvasView';
import { runEditorCommand } from '../../lib/editorCommands';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import { boardBox } from '../../utils/boardGeometry';
import {
  computeBounds,
  isSubstantialChange,
  occupancy,
  screenToWorld,
  viewForBounds,
  type FramedView,
  type FramingOptions,
  type Rect,
} from './circuitFraming';

/** Parts without a rendered element yet are assumed to be about this big (canvas px). */
const FALLBACK_PART = 64;

export interface FramingSnapshot {
  bounds: Rect;
  viewport: { width: number; height: number };
}

/**
 * Canvas-space rectangles of the boards, parts and wires. Rendered rectangles win (they include rotation,
 * scale and the real footprint of each part); the store position and known sizes cover anything not drawn yet.
 */
export function gatherCircuitRects(canvas: HTMLElement, view: { zoom: number; panX: number; panY: number }): Rect[] {
  const origin = canvas.getBoundingClientRect();
  const s = useSimulatorStore.getState();
  const out: Rect[] = [];
  const measured = (selector: string): Rect | null => {
    const el = canvas.querySelector<HTMLElement>(selector);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return null;
    return screenToWorld(r, origin, view);
  };
  for (const b of s.boards) {
    const r = measured(`[data-board-id="${CSS.escape(b.id)}"]`);
    if (r) out.push(r);
    else {
      const box = boardBox(b);
      out.push({ x1: box.left, y1: box.top, x2: box.left + box.w, y2: box.top + box.h });
    }
  }
  for (const c of s.components) {
    const r = measured(`[data-component-id="${CSS.escape(c.id)}"]`);
    if (r) out.push(r);
    else out.push({ x1: c.x, y1: c.y, x2: c.x + FALLBACK_PART, y2: c.y + FALLBACK_PART });
  }
  for (const w of s.wires) {
    // A wire whose end has not been resolved sits at 0,0: it says nothing about where the circuit is.
    const pts = [w.start, ...(w.waypoints ?? []), w.end].filter((p) => !(p.x === 0 && p.y === 0));
    for (const p of pts) out.push({ x1: p.x, y1: p.y, x2: p.x, y2: p.y });
  }
  return out;
}

/** The circuit's bounds and the canvas viewport, or null while there is no canvas or nothing on it. */
export function measureCircuit(): FramingSnapshot | null {
  const api = getCanvasViewApi();
  const canvas = api?.element();
  if (!api || !canvas) return null;
  const rect = canvas.getBoundingClientRect();
  if (rect.width < 50 || rect.height < 50) return null;
  const v = api.get();
  const bounds = computeBounds(gatherCircuitRects(canvas, v));
  return bounds ? { bounds, viewport: { width: rect.width, height: rect.height } } : null;
}

/** Margin that suits the viewport: tighter on a phone, where every pixel counts. */
export function framingOptionsFor(viewportWidth: number): Partial<FramingOptions> {
  return viewportWidth < 600 ? { margin: 10 } : { margin: 40 };
}

export interface FrameResult extends FramedView {
  bounds: Rect;
  viewport: { width: number; height: number };
  occupancy: number;
}

/** Frame the circuit now. Null when there is no canvas or nothing to frame. */
export function frameCircuit(options: Partial<FramingOptions> = {}): FrameResult | null {
  const api = getCanvasViewApi();
  const snap = measureCircuit();
  if (!api || !snap) return null;
  const view = viewForBounds(snap.bounds, snap.viewport, { ...framingOptionsFor(snap.viewport.width), ...options });
  api.set({ zoom: view.zoom, panX: view.panX, panY: view.panY });
  return { ...view, bounds: snap.bounds, viewport: snap.viewport, occupancy: occupancy(snap.bounds, view, snap.viewport) };
}

type Timer = ReturnType<typeof setTimeout>;

/** Wait this long after the last change before framing, so Velxio's own load fit has finished. */
export const FRAME_DEBOUNCE_MS = 450;
const RESIZE_DEBOUNCE_MS = 150;

/**
 * Keeps the circuit framed while the learner has not zoomed or panned themselves in this topic.
 * `fit()` is the explicit control: it always frames and clears the manual flag.
 */
export function createFramingController() {
  let manual = false;
  let lastBounds: Rect | null = null;
  let timer: Timer | null = null;
  let pointerDown = false;
  let started = false;
  let offs: Array<() => void> = [];
  let observed: HTMLElement | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let resizeTimer: Timer | null = null;
  let findTimer: Timer | null = null;

  const run = (force: boolean) => {
    timer = null;
    if (manual && !force) return;
    const snap = measureCircuit();
    if (!snap) return;
    // A drag in progress is the learner arranging parts, not a reason to move the view.
    if (pointerDown && !force) return schedule(FRAME_DEBOUNCE_MS, false);
    if (!force && lastBounds && !isSubstantialChange(lastBounds, snap.bounds)) return;
    const res = frameCircuit();
    if (res) lastBounds = res.bounds;
  };
  function schedule(ms: number, force: boolean) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => run(force), ms);
  }

  const watchCanvas = () => {
    const el = getCanvasViewApi()?.element() ?? null;
    if (el === observed) return;
    resizeObserver?.disconnect();
    observed = el;
    if (el && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        if (resizeTimer) clearTimeout(resizeTimer);
        // A resized canvas is reframed from scratch: the old bounds say nothing about the new size.
        resizeTimer = setTimeout(() => {
          if (manual) return;
          lastBounds = null;
          schedule(0, false);
        }, RESIZE_DEBOUNCE_MS);
      });
      resizeObserver.observe(el);
    }
  };

  return {
    /** Begin watching. Idempotent. */
    start() {
      if (started) return;
      started = true;
      offs.push(onManualCanvasView(() => (manual = true)));
      const down = () => (pointerDown = true);
      const up = () => (pointerDown = false);
      window.addEventListener('pointerdown', down, true);
      window.addEventListener('pointerup', up, true);
      window.addEventListener('pointercancel', up, true);
      offs.push(() => {
        window.removeEventListener('pointerdown', down, true);
        window.removeEventListener('pointerup', up, true);
        window.removeEventListener('pointercancel', up, true);
      });
      // Circuit changes: only a substantial one frames again (see isSubstantialChange).
      offs.push(
        useSimulatorStore.subscribe((s, prev) => {
          if (s.components !== prev.components || s.boards !== prev.boards || s.wires !== prev.wires) {
            schedule(FRAME_DEBOUNCE_MS, false);
          }
        }),
      );
      // The canvas mounts after the page (EditorPage is lazy), and can be replaced: look for it until it is there.
      watchCanvas();
      const poll = () => {
        watchCanvas();
        findTimer = setTimeout(poll, 500);
      };
      findTimer = setTimeout(poll, 500);
      const onWindow = () => {
        if (manual) return;
        lastBounds = null;
        schedule(RESIZE_DEBOUNCE_MS, false);
      };
      window.addEventListener('resize', onWindow);
      window.addEventListener('orientationchange', onWindow);
      document.addEventListener('fullscreenchange', onWindow);
      offs.push(() => {
        window.removeEventListener('resize', onWindow);
        window.removeEventListener('orientationchange', onWindow);
        document.removeEventListener('fullscreenchange', onWindow);
      });
    },
    stop() {
      started = false;
      offs.forEach((off) => off());
      offs = [];
      resizeObserver?.disconnect();
      resizeObserver = null;
      observed = null;
      if (timer) clearTimeout(timer);
      if (resizeTimer) clearTimeout(resizeTimer);
      if (findTimer) clearTimeout(findTimer);
      timer = resizeTimer = findTimer = null;
    },
    /** A new topic: forget the learner's zoom and pan and frame the starter circuit. */
    topicStart() {
      manual = false;
      lastBounds = null;
      schedule(FRAME_DEBOUNCE_MS, false);
    },
    /** A step began: frame again unless the learner has taken the view over. */
    stepStart() {
      lastBounds = null;
      schedule(FRAME_DEBOUNCE_MS, false);
    },
    /** The Fit control. */
    fit(): FrameResult | null {
      manual = false;
      const res = frameCircuit();
      if (res) lastBounds = res.bounds;
      return res;
    },
    isManual: () => manual,
  };
}

/** One controller for the workspace (the canvas is a singleton too). */
export const framingController = createFramingController();

/** The Fit control: frames the circuit, or falls back to Velxio's reset when no canvas is mounted. */
export function fitCircuit(): void {
  if (!framingController.fit()) runEditorCommand('view.reset');
}
