// Circuit framing (task 9.16): pure geometry that turns "what the circuit occupies" into a canvas view.
// Velxio's own "reset view" only sets zoom 1 and pan 0, and its load fit only centres the circuit,
// so a small circuit sits in a corner of a large canvas. Everything here is pure; the DOM and store
// side is in circuitFramingAdapter.ts.

/** A rectangle in canvas (world) coordinates. */
export interface Rect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface Viewport {
  width: number;
  height: number;
}

export interface FramingOptions {
  /** Empty space kept around the circuit on every side, in screen pixels. */
  margin: number;
  /** Hard floor and ceiling for the zoom. */
  minZoom: number;
  maxZoom: number;
  /** Below this zoom the pin labels get hard to read; reported, not forced (fitting wins). */
  labelReadableZoom: number;
}

export interface FramedView {
  zoom: number;
  panX: number;
  panY: number;
  /** The whole circuit lies inside the viewport minus the margin. */
  contained: boolean;
  /** Pin labels are legible at this zoom. */
  readable: boolean;
}

export const DEFAULT_FRAMING: FramingOptions = {
  margin: 32,
  minZoom: 0.2,
  maxZoom: 2,
  labelReadableZoom: 0.55,
};

const finite = (n: number) => Number.isFinite(n);

/** The smallest rectangle holding every usable rectangle; null when there is none. */
export function computeBounds(items: readonly Rect[]): Rect | null {
  let out: Rect | null = null;
  for (const r of items) {
    if (!r || !finite(r.x1) || !finite(r.y1) || !finite(r.x2) || !finite(r.y2)) continue;
    const x1 = Math.min(r.x1, r.x2);
    const x2 = Math.max(r.x1, r.x2);
    const y1 = Math.min(r.y1, r.y2);
    const y2 = Math.max(r.y1, r.y2);
    out = out
      ? { x1: Math.min(out.x1, x1), y1: Math.min(out.y1, y1), x2: Math.max(out.x2, x2), y2: Math.max(out.y2, y2) }
      : { x1, y1, x2, y2 };
  }
  return out;
}

/**
 * The zoom and pan that put `bounds` in the middle of the viewport with `margin` pixels around it.
 * The zoom is the largest that fits, kept between minZoom and maxZoom (a tiny circuit is not blown up).
 * The view maps a world point p to the screen point p * zoom + pan.
 */
export function viewForBounds(
  bounds: Rect,
  viewport: Viewport,
  options: Partial<FramingOptions> = {},
): FramedView {
  const o = { ...DEFAULT_FRAMING, ...options };
  const bw = Math.max(1, bounds.x2 - bounds.x1);
  const bh = Math.max(1, bounds.y2 - bounds.y1);
  // A viewport smaller than its margins still gets a positive area to fit into.
  const margin = Math.max(0, Math.min(o.margin, viewport.width / 4, viewport.height / 4));
  const availW = Math.max(1, viewport.width - margin * 2);
  const availH = Math.max(1, viewport.height - margin * 2);
  const fit = Math.min(availW / bw, availH / bh);
  const zoom = Math.min(o.maxZoom, Math.max(o.minZoom, fit));
  const cx = (bounds.x1 + bounds.x2) / 2;
  const cy = (bounds.y1 + bounds.y2) / 2;
  return {
    zoom,
    panX: viewport.width / 2 - cx * zoom,
    panY: viewport.height / 2 - cy * zoom,
    contained: bw * zoom <= availW + 1e-6 && bh * zoom <= availH + 1e-6,
    readable: zoom >= o.labelReadableZoom,
  };
}

/** Screen rectangle of a world rectangle under a view. */
export function worldToScreen(r: Rect, view: { zoom: number; panX: number; panY: number }): Rect {
  return {
    x1: r.x1 * view.zoom + view.panX,
    y1: r.y1 * view.zoom + view.panY,
    x2: r.x2 * view.zoom + view.panX,
    y2: r.y2 * view.zoom + view.panY,
  };
}

/** A screen rectangle (client coordinates) to world coordinates, given the canvas origin and view. */
export function screenToWorld(
  r: { left: number; top: number; right: number; bottom: number },
  canvasOrigin: { left: number; top: number },
  view: { zoom: number; panX: number; panY: number },
): Rect {
  return {
    x1: (r.left - canvasOrigin.left - view.panX) / view.zoom,
    y1: (r.top - canvasOrigin.top - view.panY) / view.zoom,
    x2: (r.right - canvasOrigin.left - view.panX) / view.zoom,
    y2: (r.bottom - canvasOrigin.top - view.panY) / view.zoom,
  };
}

/** Share of the viewport the bounds occupy (0..1) under a view. */
export function occupancy(bounds: Rect, view: { zoom: number; panX: number; panY: number }, viewport: Viewport): number {
  const s = worldToScreen(bounds, view);
  const area = Math.max(0, s.x2 - s.x1) * Math.max(0, s.y2 - s.y1);
  return viewport.width > 0 && viewport.height > 0 ? area / (viewport.width * viewport.height) : 0;
}

/**
 * Whether the circuit changed enough to be framed again on its own: it grew or shrank by more than a
 * quarter in either direction, or its centre moved by more than a quarter of its size.
 */
export function isSubstantialChange(prev: Rect | null, next: Rect): boolean {
  if (!prev) return true;
  const pw = Math.max(1, prev.x2 - prev.x1);
  const ph = Math.max(1, prev.y2 - prev.y1);
  const nw = Math.max(1, next.x2 - next.x1);
  const nh = Math.max(1, next.y2 - next.y1);
  if (Math.abs(nw - pw) / pw > 0.25 || Math.abs(nh - ph) / ph > 0.25) return true;
  const dx = Math.abs((next.x1 + next.x2) / 2 - (prev.x1 + prev.x2) / 2);
  const dy = Math.abs((next.y1 + next.y2) / 2 - (prev.y1 + prev.y2) / 2);
  return dx > Math.max(pw, nw) * 0.25 || dy > Math.max(ph, nh) * 0.25;
}
