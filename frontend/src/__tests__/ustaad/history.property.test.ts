import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { createHistory, DEFAULT_HISTORY_DEPTH, type CircuitSnapshot } from '../../ustaad/core/history';

// Feature: ustaad-learning-platform, Property 18: Undo and redo restore history exactly
// **Validates: Requirements 13.6**

type Snap = CircuitSnapshot<{ id: string }, { id: string; from: string; to: string }>;

const snap = (n: number): Snap => ({
  components: [{ id: `c${n}` }],
  wires: n % 2 ? [{ id: `w${n}`, from: `a${n}`, to: `b${n}` }] : [],
});

type Op = { t: 'record'; n: number } | { t: 'undo' } | { t: 'redo' };

const arbOps = fc.array(
  fc.oneof(
    fc.record({ t: fc.constant('record' as const), n: fc.integer({ min: 0, max: 6 }) }),
    fc.constant({ t: 'undo' as const }),
    fc.constant({ t: 'redo' as const }),
  ),
  { maxLength: 60 },
) as fc.Arbitrary<Op[]>;

const RUNS = { numRuns: 100 };

describe('Property 18: Undo and redo restore history exactly', () => {
  it('matches a reference model (arrays + cursor) for any interleaving', () => {
    fc.assert(
      fc.property(arbOps, (ops) => {
        const h = createHistory<Snap>();
        let states: Snap[] = [];
        let idx = -1;
        for (const op of ops) {
          if (op.t === 'record') {
            const s = snap(op.n);
            const same = idx >= 0 && JSON.stringify(states[idx]) === JSON.stringify(s);
            const res = h.record(s);
            expect(res).toBe(!same);
            if (!same) {
              states = states.slice(0, idx + 1);
              states.push(s);
              idx = states.length - 1;
            }
          } else if (op.t === 'undo') {
            const res = h.undo();
            if (idx > 0) {
              idx -= 1;
              expect(res).toEqual(states[idx]);
            } else expect(res).toBeNull();
          } else {
            const res = h.redo();
            if (idx >= 0 && idx < states.length - 1) {
              idx += 1;
              expect(res).toEqual(states[idx]);
            } else expect(res).toBeNull();
          }
          expect(h.current()).toEqual(idx >= 0 ? states[idx] : null);
          expect(h.canUndo()).toBe(idx > 0);
          expect(h.canRedo()).toBe(idx >= 0 && idx < states.length - 1);
        }
      }),
      RUNS,
    );
  });

  it('undoing k edits restores the snapshot k edits earlier; redoing restores the latest', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 40 }), fc.nat(), (count, kSeed) => {
        const h = createHistory<Snap>();
        const all = Array.from({ length: count }, (_, i) => snap(i));
        all.forEach((s) => h.record(s));
        const k = kSeed % count; // 0..count-1
        let last: Snap | null = null;
        for (let i = 0; i < k; i++) last = h.undo();
        expect(h.current()).toEqual(all[count - 1 - k]);
        if (k > 0) expect(last).toEqual(all[count - 1 - k]);
        for (let i = 0; i < k; i++) last = h.redo();
        expect(h.current()).toEqual(all[count - 1]);
        expect(h.canRedo()).toBe(false);
      }),
      RUNS,
    );
  });

  it('recording after an undo clears the redo stack', () => {
    fc.assert(
      fc.property(fc.integer({ min: 2, max: 30 }), fc.integer({ min: 1, max: 29 }), (count, kRaw) => {
        const k = Math.min(kRaw, count - 1);
        const h = createHistory<Snap>();
        for (let i = 0; i < count; i++) h.record(snap(i));
        for (let i = 0; i < k; i++) h.undo();
        expect(h.canRedo()).toBe(true);
        const fresh = snap(1000);
        expect(h.record(fresh)).toBe(true);
        expect(h.canRedo()).toBe(false);
        expect(h.redo()).toBeNull();
        expect(h.current()).toEqual(fresh);
        expect(h.size()).toBe(count - k + 1);
      }),
      RUNS,
    );
  });

  it('drops the oldest states beyond the depth cap of 100', () => {
    fc.assert(
      fc.property(fc.integer({ min: 101, max: 160 }), (count) => {
        const h = createHistory<Snap>();
        for (let i = 0; i < count; i++) h.record(snap(i));
        expect(DEFAULT_HISTORY_DEPTH).toBe(100);
        expect(h.size()).toBe(100);
        expect(h.current()).toEqual(snap(count - 1));
        let steps = 0;
        let oldest: Snap | null = null;
        for (let r = h.undo(); r !== null; r = h.undo()) {
          steps++;
          oldest = r;
        }
        expect(steps).toBe(99);
        expect(oldest).toEqual(snap(count - 100));
      }),
      RUNS,
    );
  });
});
