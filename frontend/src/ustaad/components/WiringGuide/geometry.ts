// Pure geometry for the wiring guide overlay (task 9.8). No React and no DOM.
//
// The overlay lives INSIDE Velxio's `.canvas-world` element, so the browser applies the canvas pan
// and zoom to it. Every point here is therefore in world space (the same space as wire endpoints).
// The screen helpers exist for the parts that must stay one size on screen (rings, labels) and for
// placing labels away from the canvas edges.

export interface Pt {
  x: number;
  y: number;
}

export interface View {
  zoom: number;
  panX: number;
  panY: number;
}

/** Reads `translate(Xpx, Ypx) scale(Z)`, the transform SimulatorCanvas writes on `.canvas-world`. */
export function parseWorldTransform(transform: string | null | undefined): View | null {
  if (!transform) return null;
  const t = /translate\(\s*(-?[\d.]+(?:e-?\d+)?)px\s*,\s*(-?[\d.]+(?:e-?\d+)?)px\s*\)/i.exec(transform);
  const s = /scale\(\s*(-?[\d.]+(?:e-?\d+)?)\s*\)/i.exec(transform);
  if (!t || !s) return null;
  const zoom = Number(s[1]);
  if (!Number.isFinite(zoom) || zoom <= 0) return null;
  return { zoom, panX: Number(t[1]), panY: Number(t[2]) };
}

/** World point to a point of the canvas viewport (origin at the canvas top-left corner). */
export function worldToCanvas(p: Pt, view: View): Pt {
  return { x: p.x * view.zoom + view.panX, y: p.y * view.zoom + view.panY };
}

/** The inverse of worldToCanvas. */
export function canvasToWorld(p: Pt, view: View): Pt {
  return { x: (p.x - view.panX) / view.zoom, y: (p.y - view.panY) / view.zoom };
}

/** A length that is `px` pixels on screen, in world units. */
export function screenToWorldLength(px: number, zoom: number): number {
  return zoom > 0 ? px / zoom : px;
}

/** Index of the closest pair (one point from each list), or null when either list is empty. */
export function closestPair(as: readonly Pt[], bs: readonly Pt[]): [number, number] | null {
  let best: [number, number] | null = null;
  let bestD = Infinity;
  as.forEach((a, i) =>
    bs.forEach((b, j) => {
      const d = (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = [i, j];
      }
    }),
  );
  return best;
}

/**
 * Control points of a gentle cubic bezier from a to b. The curve bows sideways, away from the straight
 * line, so it stays visible over a wire that already runs between the two pins.
 */
export function bezierPath(a: Pt, b: Pt): string {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const bow = Math.min(60, len * 0.25);
  // Unit normal, pointing up on screen where there is a choice.
  let nx = -dy / len;
  let ny = dx / len;
  if (ny > 0) {
    nx = -nx;
    ny = -ny;
  }
  const c1 = { x: a.x + dx / 3 + nx * bow, y: a.y + dy / 3 + ny * bow };
  const c2 = { x: a.x + (2 * dx) / 3 + nx * bow, y: a.y + (2 * dy) / 3 + ny * bow };
  const f = (n: number) => Math.round(n * 100) / 100;
  return `M ${f(a.x)} ${f(a.y)} C ${f(c1.x)} ${f(c1.y)}, ${f(c2.x)} ${f(c2.y)}, ${f(b.x)} ${f(b.y)}`;
}

export type ChipSide = 'above' | 'below';

export interface ChipPlacement {
  /** Offset of the chip's top-left corner from the pin, in screen pixels. */
  dx: number;
  dy: number;
  side: ChipSide;
}

/** Gap kept between the ring edge and the chip, in screen pixels. */
export const CHIP_GAP = 8;

/**
 * Where a label chip goes relative to its pin, in screen pixels. It sits above or below the pin (never beside
 * it, never over it), centred on the pin, and is moved sideways to stay inside the viewport. When there is no
 * room on the preferred side it flips to the other one.
 *
 * `pin` is the pin's position in the canvas viewport; `ringRadius` is the highlight ring's radius.
 */
export function placeChip(
  pin: Pt,
  chip: { w: number; h: number },
  viewport: { w: number; h: number },
  prefer: ChipSide,
  ringRadius: number,
  edge = 6,
): ChipPlacement {
  const need = ringRadius + CHIP_GAP + chip.h;
  const roomAbove = pin.y - edge >= need;
  const roomBelow = viewport.h - edge - pin.y >= need;
  let side: ChipSide = prefer;
  if (prefer === 'above' && !roomAbove && roomBelow) side = 'below';
  else if (prefer === 'below' && !roomBelow && roomAbove) side = 'above';
  const dy = side === 'above' ? -(ringRadius + CHIP_GAP + chip.h) : ringRadius + CHIP_GAP;
  let left = pin.x - chip.w / 2;
  const maxLeft = viewport.w - edge - chip.w;
  left = Math.max(edge, Math.min(left, Math.max(edge, maxLeft)));
  return { dx: left - pin.x, dy, side };
}
