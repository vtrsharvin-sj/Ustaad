// Task 9.16: circuit framing geometry (unit and property tests).
// **Validates: Requirements 13.1**
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  computeBounds,
  isSubstantialChange,
  occupancy,
  screenToWorld,
  viewForBounds,
  worldToScreen,
  type Rect,
} from '../../ustaad/services/circuitFraming';

const arbRect = fc
  .record({ x: fc.integer({ min: -500, max: 1500 }), y: fc.integer({ min: -500, max: 1500 }), w: fc.integer({ min: 1, max: 900 }), h: fc.integer({ min: 1, max: 700 }) })
  .map(({ x, y, w, h }): Rect => ({ x1: x, y1: y, x2: x + w, y2: y + h }));
const arbViewport = fc.record({ width: fc.integer({ min: 300, max: 2000 }), height: fc.integer({ min: 300, max: 1200 }) });

describe('computeBounds', () => {
  it('is null for nothing and ignores non-finite rectangles', () => {
    expect(computeBounds([])).toBeNull();
    expect(computeBounds([{ x1: NaN, y1: 0, x2: 1, y2: 1 }])).toBeNull();
  });
  it('unites rectangles', () => {
    expect(computeBounds([{ x1: 0, y1: 0, x2: 10, y2: 10 }, { x1: 50, y1: -5, x2: 60, y2: 5 }])).toEqual({ x1: 0, y1: -5, x2: 60, y2: 10 });
  });
  it('property: contains every input', () => {
    fc.assert(
      fc.property(fc.array(arbRect, { minLength: 1, maxLength: 12 }), (rs) => {
        const b = computeBounds(rs)!;
        for (const r of rs) {
          expect(b.x1).toBeLessThanOrEqual(r.x1);
          expect(b.y1).toBeLessThanOrEqual(r.y1);
          expect(b.x2).toBeGreaterThanOrEqual(r.x2);
          expect(b.y2).toBeGreaterThanOrEqual(r.y2);
        }
      }),
      { numRuns: 100 },
    );
  });
});

describe('viewForBounds', () => {
  it('centres a small circuit and does not blow it up past maxZoom', () => {
    const v = viewForBounds({ x1: 0, y1: 0, x2: 100, y2: 100 }, { width: 1000, height: 800 }, { margin: 40 });
    expect(v.zoom).toBe(2);
    expect(v.panX + 50 * v.zoom).toBeCloseTo(500);
    expect(v.panY + 50 * v.zoom).toBeCloseTo(400);
  });
  it('zooms out to fit a large circuit', () => {
    const v = viewForBounds({ x1: 0, y1: 0, x2: 2000, y2: 500 }, { width: 1000, height: 800 }, { margin: 50 });
    expect(v.zoom).toBeCloseTo(0.45);
    expect(v.contained).toBe(true);
  });
  it('reports labels as unreadable below labelReadableZoom', () => {
    expect(viewForBounds({ x1: 0, y1: 0, x2: 4000, y2: 100 }, { width: 800, height: 600 }).readable).toBe(false);
  });
  it('property: when the fit zoom is within limits, the view contains the bounds inside the margins', () => {
    fc.assert(
      fc.property(arbRect, arbViewport, fc.integer({ min: 8, max: 64 }), (bounds, vp, margin) => {
        const v = viewForBounds(bounds, vp, { margin, minZoom: 0.05, maxZoom: 1.5 });
        const s = worldToScreen(bounds, v);
        const eps = 1e-6;
        expect(v.contained).toBe(true);
        expect(s.x1).toBeGreaterThanOrEqual(margin - eps);
        expect(s.y1).toBeGreaterThanOrEqual(margin - eps);
        expect(s.x2).toBeLessThanOrEqual(vp.width - margin + eps);
        expect(s.y2).toBeLessThanOrEqual(vp.height - margin + eps);
        // centred
        expect((s.x1 + s.x2) / 2).toBeCloseTo(vp.width / 2, 5);
        expect((s.y1 + s.y2) / 2).toBeCloseTo(vp.height / 2, 5);
        expect(v.zoom).toBeLessThanOrEqual(1.5);
      }),
      { numRuns: 200 },
    );
  });
});

describe('coordinate helpers', () => {
  it('screenToWorld inverts worldToScreen', () => {
    const view = { zoom: 0.8, panX: 33, panY: -12 };
    const r: Rect = { x1: 10, y1: 20, x2: 110, y2: 90 };
    const s = worldToScreen(r, view);
    const w = screenToWorld({ left: s.x1 + 5, top: s.y1 + 7, right: s.x2 + 5, bottom: s.y2 + 7 }, { left: 5, top: 7 }, view);
    expect(w.x1).toBeCloseTo(r.x1);
    expect(w.y2).toBeCloseTo(r.y2);
  });
  it('occupancy is the screen share of the circuit', () => {
    const view = { zoom: 1, panX: 0, panY: 0 };
    expect(occupancy({ x1: 0, y1: 0, x2: 500, y2: 400 }, view, { width: 1000, height: 800 })).toBeCloseTo(0.25);
  });
});

describe('isSubstantialChange', () => {
  const base: Rect = { x1: 0, y1: 0, x2: 400, y2: 300 };
  it('ignores a small tweak and notices growth, shrinkage or a move', () => {
    expect(isSubstantialChange(base, { x1: 0, y1: 0, x2: 420, y2: 310 })).toBe(false);
    expect(isSubstantialChange(base, { x1: 0, y1: 0, x2: 600, y2: 300 })).toBe(true);
    expect(isSubstantialChange(base, { x1: 200, y1: 0, x2: 600, y2: 300 })).toBe(true);
    expect(isSubstantialChange(null, base)).toBe(true);
  });
});
