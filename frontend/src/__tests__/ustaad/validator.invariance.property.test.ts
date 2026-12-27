import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { validateCircuit } from '../../ustaad/core/circuitValidator';
import { netsFromWires } from '../../ustaad/services/netAdapter';
import { LESSONS } from '../../ustaad/lessons';
import { circuitLessonIds, getStepCircuit, solvedFor } from '../../ustaad/lessons/circuits';
import { BOARD_5V, BOARD_GND, BOARD_PINS } from '../../ustaad/lessons/pinTables';
import type { LessonV2 } from '../../ustaad/core/types';

// Feature: ustaad-learning-platform, Property 15: Validation is invariant under order, direction and equivalent choices
// **Validates: Requirements 12.3, 12.12**

interface W { start: { componentId: string; pinName: string }; end: { componentId: string; pinName: string } }

interface Topic { lesson: LessonV2; step: number }

const TOPICS: Topic[] = circuitLessonIds().flatMap((id) => {
  const lesson = LESSONS.find((l) => l.id === id)!;
  return lesson.steps
    .map((_, step) => ({ lesson, step }))
    .filter(({ step }) => (getStepCircuit(id, step)?.spec.required.length ?? 0) > 0);
});

const alias = (l: LessonV2, id: string) => (id === 'arduino-uno' ? l.board : id);

function baseWires(t: Topic): W[] {
  return solvedFor(t.lesson, t.step).wires.map((w) => ({
    start: { componentId: alias(t.lesson, w.start.componentId), pinName: w.start.pinName },
    end: { componentId: alias(t.lesson, w.end.componentId), pinName: w.end.pinName },
  }));
}

function check(t: Topic, wires: W[]) {
  const board = t.lesson.board;
  const ties: string[][] = [
    BOARD_GND[board].map((p) => `${board}:${p}`),
    BOARD_5V[board].map((p) => `${board}:${p}`),
  ];
  for (const c of t.lesson.components) {
    if (c.type === 'wokwi-pushbutton') {
      ties.push([`${c.id}:1.l`, `${c.id}:1.r`], [`${c.id}:2.l`, `${c.id}:2.r`]);
    }
  }
  const spec = getStepCircuit(t.lesson.id, t.step)!.spec;
  return validateCircuit(netsFromWires(wires, ties), spec, { boardIds: [board] });
}

/** Swap pin names '1' and '2' on every wire end of one component (buttons: 1.x and 2.x). */
function swapTerminals(wires: W[], id: string): W[] {
  const fix = (p: string) => {
    const m = /^([12])(\.[lr])?$/.exec(p);
    return m ? `${m[1] === '1' ? '2' : '1'}${m[2] ?? ''}` : p;
  };
  const end = (e: W['start']) => (e.componentId === id ? { ...e, pinName: fix(e.pinName) } : e);
  return wires.map((w) => ({ start: end(w.start), end: end(w.end) }));
}

const arbCircuit = fc.constantFrom(...TOPICS).chain((t) => {
  const base = baseWires(t);
  const board = t.lesson.board;
  const orientable = t.lesson.components
    .filter((c) => c.type === 'wokwi-resistor' || c.type === 'wokwi-pushbutton')
    .map((c) => c.id);
  const used = new Set(base.flatMap((w) => [w.start, w.end]).filter((e) => e.componentId === board).map((e) => e.pinName));
  const spare = BOARD_PINS[board].filter(
    (p) => !used.has(p) && !BOARD_GND[board].includes(p) && !BOARD_5V[board].includes(p) && !/^(3\.?3V|3V3|VIN|AREF|IOREF|RESET|EN|VP|VN)/.test(p),
  );
  return fc.record({
    t: fc.constant(t),
    order: fc.shuffledSubarray(base.map((_, i) => i), { minLength: base.length, maxLength: base.length }),
    flips: fc.array(fc.boolean(), { minLength: base.length, maxLength: base.length }),
    gnd: fc.array(fc.nat(), { minLength: base.length * 2, maxLength: base.length * 2 }),
    swaps: fc.array(fc.boolean(), { minLength: orientable.length, maxLength: orientable.length }),
    extras: fc.array(fc.tuple(fc.constantFrom(...spare), fc.constantFrom(...spare)), { maxLength: 3 }),
    extraAt: fc.nat(),
  }).map((g) => ({ ...g, base, orientable, board }));
});

describe('Property 15: validation is invariant under order, direction and equivalent choices', () => {
  it('has topics to test', () => {
    expect(TOPICS.length).toBeGreaterThan(20);
    expect(TOPICS.some((t) => getStepCircuit(t.lesson.id, t.step)!.mode === 'inspect')).toBe(true);
    expect(TOPICS.some((t) => getStepCircuit(t.lesson.id, t.step)!.mode === 'build')).toBe(true);
  });

  it('canonical solved circuits are complete', () => {
    for (const t of TOPICS) {
      const r = check(t, baseWires(t));
      expect(r.complete, `${t.lesson.id}:${t.step} ${JSON.stringify(r)}`).toBe(true);
    }
  });

  it('any reordering, flipping, equivalent ground, terminal swap and unrelated wires give the same complete result', () => {
    fc.assert(
      fc.property(arbCircuit, (g) => {
        const canonical = check(g.t, g.base);
        let wires: W[] = g.order.map((i) => g.base[i]);
        wires = wires.map((w, i) => (g.flips[i] ? { start: w.end, end: w.start } : w));
        const gnds = BOARD_GND[g.board];
        let k = 0;
        const reGnd = (e: W['start']) =>
          e.componentId === g.board && gnds.includes(e.pinName)
            ? { ...e, pinName: gnds[g.gnd[k++ % g.gnd.length] % gnds.length] }
            : e;
        wires = wires.map((w) => ({ start: reGnd(w.start), end: reGnd(w.end) }));
        g.orientable.forEach((id, i) => {
          if (g.swaps[i]) wires = swapTerminals(wires, id);
        });
        const extra: W[] = g.extras
          .filter(([a, b]) => a !== b)
          .map(([a, b]) => ({ start: { componentId: g.board, pinName: a }, end: { componentId: g.board, pinName: b } }));
        const at = wires.length ? g.extraAt % (wires.length + 1) : 0;
        wires = [...wires.slice(0, at), ...extra, ...wires.slice(at)];

        const r = check(g.t, wires);
        expect(r).toEqual(canonical);
        expect(r.complete).toBe(true);
      }),
      { numRuns: 200 },
    );
  });
});
