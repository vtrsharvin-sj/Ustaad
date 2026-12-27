import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { LESSONS } from '../../ustaad/lessons';
import { circuitLessonIds, getStepCircuit, solvedFor } from '../../ustaad/lessons/circuits';
import { BOARD_5V, BOARD_GND } from '../../ustaad/lessons/pinTables';
import { validateCircuit } from '../../ustaad/core/circuitValidator';
import { netsFromWires } from '../../ustaad/services/netAdapter';
import type { CircuitSpec, LessonV2 } from '../../ustaad/core/types';

const BOARD = 'arduino-uno';

interface Case {
  lesson: LessonV2;
  spec: CircuitSpec;
  wires: Array<{ start: { componentId: string; pinName: string }; end: { componentId: string; pinName: string } }>;
  pins: Array<{ componentId: string; pinName: string }>;
}

// One case per wire step of every lesson that has a circuit.
const CASES: Case[] = [];
for (const id of circuitLessonIds()) {
  const lesson = LESSONS.find((l) => l.id === id)!;
  lesson.steps.forEach((_s, i) => {
    const c = getStepCircuit(id, i);
    if (!c) return;
    const fix = (r: { componentId: string; pinName: string }) => (r.componentId === BOARD ? { ...r, componentId: lesson.board } : r);
    const wires = solvedFor(lesson, i).wires.map((w) => ({ start: fix(w.start), end: fix(w.end) }));
    const seen = new Map<string, { componentId: string; pinName: string }>();
    const add = (componentId: string, pinName: string) => seen.set(`${componentId}:${pinName}`, { componentId, pinName });
    for (const w of wires) {
      add(w.start.componentId, w.start.pinName);
      add(w.end.componentId, w.end.pinName);
    }
    for (const r of c.spec.required) for (const g of [r.a, r.b]) for (const p of g.anyOf) add(p.componentId, p.pin);
    for (const p of BOARD_GND[lesson.board]) add(lesson.board, p);
    CASES.push({ lesson, spec: c.spec, wires, pins: [...seen.values()] });
  });
}

const arbCase = fc.constantFrom(...CASES).chain((c) =>
  fc.record({
    c: fc.constant(c),
    keep: fc.array(fc.boolean(), { minLength: c.wires.length, maxLength: c.wires.length }),
    flip: fc.array(fc.boolean(), { minLength: c.wires.length, maxLength: c.wires.length }),
    extra: fc.array(fc.tuple(fc.nat(c.pins.length - 1), fc.nat(c.pins.length - 1)), { maxLength: 4 }),
  }),
);

describe('validator result shape property tests', () => {
  it('has circuit cases to test', () => {
    expect(CASES.length).toBeGreaterThan(0);
  });

  // Feature: ustaad-learning-platform, Property 16: Result shape and completeness
  // **Validates: Requirements 12.5, 12.11**
  it('Property 16: Result shape and completeness', () => {
    fc.assert(
      fc.property(arbCase, ({ c, keep, flip, extra }) => {
        const wires = c.wires
          .filter((_, i) => keep[i])
          .map((w, i) => (flip[i] ? { start: w.end, end: w.start } : w));
        for (const [a, b] of extra) wires.push({ start: c.pins[a], end: c.pins[b] });
        const ties = [BOARD_GND[c.lesson.board].map((p) => `${c.lesson.board}:${p}`), BOARD_5V[c.lesson.board].map((p) => `${c.lesson.board}:${p}`)];
        const r = validateCircuit(netsFromWires(wires, ties), c.spec, { boardIds: [c.lesson.board] });

        // Every required connection exactly once, in spec order, with a valid status.
        expect(r.connections.map((x) => x.id)).toEqual(c.spec.required.map((x) => x.id));
        for (const x of r.connections) expect(['satisfied', 'missing']).toContain(x.status);
        // complete iff all satisfied and no mistakes.
        const allSatisfied = r.connections.every((x) => x.status === 'satisfied');
        expect(r.complete).toBe(allSatisfied && r.mistakes.length === 0);
      }),
      { numRuns: 200 },
    );
  });

  it('the untouched solved circuit is complete', () => {
    for (const c of CASES.filter((x) => x.spec.required.length > 0)) {
      const ties = [BOARD_GND[c.lesson.board].map((p) => `${c.lesson.board}:${p}`), BOARD_5V[c.lesson.board].map((p) => `${c.lesson.board}:${p}`)];
      const r = validateCircuit(netsFromWires(c.wires, ties), c.spec, { boardIds: [c.lesson.board] });
      expect(r.complete, c.lesson.id).toBe(true);
    }
  });
});





