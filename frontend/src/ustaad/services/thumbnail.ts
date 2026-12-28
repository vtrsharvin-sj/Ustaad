// Project thumbnails (task 15.4).
//
// The canvas itself is a mix of web components and SVG that cannot be rasterised reliably, so the thumbnail
// is a small schematic SVG drawn from the saved circuit: boards as rounded rectangles, parts as chips and
// wires as coloured polylines at their real canvas positions. It is stored as an SVG data URL, which keeps
// it sharp at any card size and far below the 60 KB cap. The drawing keeps the circuit's aspect ratio
// (preserveAspectRatio meet), so it is never stretched.
import type { WorkspacePayload } from './storage/types';

export const THUMBNAIL_MAX_BYTES = 60 * 1024;
/** Thumbnails are refreshed at most this often while a project is being edited. */
export const THUMBNAIL_INTERVAL_MS = 30_000;
const W = 320;
const H = 200;

/** Approximate on-canvas size of each board kind, in canvas pixels. */
const BOARD_SIZE: Record<string, [number, number]> = {
  'arduino-uno': [274, 210],
  'arduino-nano': [180, 70],
  'arduino-mega': [400, 210],
  esp32: [150, 260],
};
const PART_SIZE: [number, number] = [44, 44];

interface Pt { x: number; y: number }
const num = (v: unknown, d = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** Only plain colour values reach the SVG, so stored data can never inject markup. */
const safeColour = (c: unknown): string =>
  typeof c === 'string' && /^(#[0-9a-fA-F]{3,8}|[a-zA-Z]{3,20})$/.test(c) ? c : '#22c55e';

interface Shapes {
  boards: { x: number; y: number; w: number; h: number }[];
  parts: { x: number; y: number; w: number; h: number }[];
  wires: Pt[][];
}

function shapesOf(payload: WorkspacePayload): Shapes {
  const boards = (Array.isArray(payload.boards) ? payload.boards : []).filter(isObj).map((b) => {
    const [w, h] = BOARD_SIZE[String(b.boardKind)] ?? [240, 180];
    return { x: num(b.x), y: num(b.y), w, h };
  });
  // Where each part's wires end, so a part is drawn large enough to cover its own pins.
  const ends = new Map<string, Pt[]>();
  for (const w of (Array.isArray(payload.wires) ? payload.wires : []).filter(isObj)) {
    for (const e of [w.start, w.end]) {
      if (!isObj(e) || typeof e.componentId !== 'string') continue;
      const list = ends.get(e.componentId) ?? [];
      list.push({ x: num(e.x), y: num(e.y) });
      ends.set(e.componentId, list);
    }
  }
  const parts = (Array.isArray(payload.components) ? payload.components : [])
    .filter(isObj)
    .filter((c) => !String(c.metadataId ?? '').startsWith('arduino-') && c.metadataId !== 'breadboard')
    .map((c) => {
      const x = num(c.x);
      const y = num(c.y);
      let [x2, y2] = [x + PART_SIZE[0], y + PART_SIZE[1]];
      for (const p of ends.get(String(c.id)) ?? []) {
        // Ignore stale endpoints far from the part (an unrouted wire stored before positions were computed).
        if (Math.abs(p.x - x) > 400 || Math.abs(p.y - y) > 400) continue;
        x2 = Math.max(x2, p.x + 6);
        y2 = Math.max(y2, p.y + 6);
      }
      return { x, y, w: x2 - x, h: y2 - y };
    });
  const wires = (Array.isArray(payload.wires) ? payload.wires : [])
    .filter(isObj)
    .filter((w) => !w.bb && isObj(w.start) && isObj(w.end))
    .map((w) => {
      const s = w.start as Record<string, unknown>;
      const e = w.end as Record<string, unknown>;
      const mid = (Array.isArray(w.waypoints) ? w.waypoints : []).filter(isObj).map((p) => ({ x: num(p.x), y: num(p.y) }));
      return [{ x: num(s.x), y: num(s.y) }, ...mid, { x: num(e.x), y: num(e.y) }];
    });
  return { boards, parts, wires };
}

const r1 = (n: number): string => String(Math.round(n * 10) / 10);

/** Schematic SVG markup of the circuit, or null when there is nothing to draw. */
export function thumbnailSvg(payload: WorkspacePayload, colours = { bg: '#0f172a', board: '#1e3a8a', part: '#334155', stroke: '#94a3b8' }): string | null {
  const s = shapesOf(payload);
  const xs: number[] = [];
  const ys: number[] = [];
  for (const r of [...s.boards, ...s.parts]) {
    xs.push(r.x, r.x + r.w);
    ys.push(r.y, r.y + r.h);
  }
  for (const w of s.wires) for (const p of w) {
    xs.push(p.x);
    ys.push(p.y);
  }
  if (!xs.length) return null;
  const pad = 24;
  const minX = Math.min(...xs) - pad;
  const minY = Math.min(...ys) - pad;
  const bw = Math.max(Math.max(...xs) + pad - minX, 1);
  const bh = Math.max(Math.max(...ys) + pad - minY, 1);
  // Fit the circuit into the fixed frame without distortion.
  const k = Math.min(W / bw, H / bh);
  const ox = (W - bw * k) / 2 - minX * k;
  const oy = (H - bh * k) / 2 - minY * k;
  const tx = (x: number) => r1(x * k + ox);
  const ty = (y: number) => r1(y * k + oy);
  const out: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid meet">`,
    `<rect width="${W}" height="${H}" fill="${colours.bg}"/>`,
  ];
  for (const b of s.boards) {
    out.push(`<rect x="${tx(b.x)}" y="${ty(b.y)}" width="${r1(b.w * k)}" height="${r1(b.h * k)}" rx="${r1(8 * k)}" fill="${colours.board}" stroke="${colours.stroke}" stroke-width="1"/>`);
  }
  for (const p of s.parts) {
    out.push(`<rect x="${tx(p.x)}" y="${ty(p.y)}" width="${r1(p.w * k)}" height="${r1(p.h * k)}" rx="${r1(6 * k)}" fill="${colours.part}" stroke="${colours.stroke}" stroke-width="1"/>`);
  }
  const raw = Array.isArray(payload.wires) ? payload.wires.filter(isObj).filter((w) => !w.bb && isObj(w.start) && isObj(w.end)) : [];
  s.wires.forEach((pts, i) => {
    const colour = safeColour(raw[i]?.color);
    const d = pts.map((p, j) => `${j ? 'L' : 'M'}${tx(p.x)} ${ty(p.y)}`).join('');
    out.push(`<path d="${d}" fill="none" stroke="${colour}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`);
  });
  out.push('</svg>');
  return out.join('');
}

/** UTF-8 length of a string (what the data URL costs in storage). */
const byteLength = (s: string): number => new TextEncoder().encode(s).length;

/**
 * Thumbnail data URL for a project payload, or null when there is nothing to draw or the result would
 * exceed THUMBNAIL_MAX_BYTES (then the card shows the board illustration).
 */
export function buildThumbnail(payload: WorkspacePayload, maxBytes = THUMBNAIL_MAX_BYTES): string | null {
  const svg = thumbnailSvg(payload);
  if (!svg) return null;
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  return byteLength(url) <= maxBytes ? url : null;
}

/** Calls `make` at most once per interval; in between it returns the last value. */
export function createThumbnailThrottle(nowMs: () => number = () => Date.now(), intervalMs = THUMBNAIL_INTERVAL_MS) {
  let last = Number.NEGATIVE_INFINITY;
  let value: string | undefined;
  return {
    next(make: () => string | null, current?: string): string | undefined {
      const now = nowMs();
      if (value === undefined && current) value = current;
      if (now - last < intervalMs && value !== undefined) return value;
      last = now;
      value = make() ?? value;
      return value;
    },
    /** Forces the next call to rebuild (a different project opened). */
    reset(): void {
      last = Number.NEGATIVE_INFINITY;
      value = undefined;
    },
  };
}
