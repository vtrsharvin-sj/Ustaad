import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { validateCircuit } from '../../ustaad/core/circuitValidator';
import { netsFromWires } from '../../ustaad/services/netAdapter';
import { LESSONS } from '../../ustaad/lessons';
import { circuitLessonIds, getStepCircuit, solvedFor } from '../../ustaad/lessons/circuits';
import { BOARD_5V, BOARD_GND, BOARD_PINS } from '../../ustaad/lessons/pinTables';
import type { LessonV2 } from '../../ustaad/core/types';

// Feature: ustaad-learning-platform, Property 17: Each wiring mistake is detected
// **Validates: Requirements 12.6, 12.7, 12.8, 12.9, 12.10**

interface E { componentId: string; pinName: string }
interface W { start: E; end: E }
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
    if (c.type === 'wokwi-pushbutton') ties.push([`${c.id}:1.l`, `${c.id}:1.r`], [`${c.id}:2.l`, `${c.id}:2.r`]);
  }
  const spec = getStepCircuit(t.lesson.id, t.step)!.spec;
  return validateCircuit(netsFromWires(wires, ties), spec, { boardIds: [board] });
}

const touches = (w: W, id: string) => w.start.componentId === id || w.end.componentId === id;
const endOn = (w: W, id: string) => (w.start.componentId === id ? w.start : w.end);
const otherEnd = (w: W, id: string) => (w.start.componentId === id ? w.end : w.start);
const mk = (a: E, b: E): W => ({ start: a, end: b });

const specOf = (t: Topic) => getStepCircuit(t.lesson.id, t.step)!.spec;

// ─── applicability, per mutation kind ───────────────────────────────────────

/** reversed: the spec has a polarized LED that is wired. */
const reversedTargets = (t: Topic) =>
  specOf(t).polarized.filter((p) => baseWires(t).some((w) => touches(w, p.componentId))).map((p) => p.componentId);

/** missingResistor: an LED that requires a series resistor, where the LED anode is wired to a resistor
 *  whose other terminal is wired directly to a board source pin, and the cathode reaches ground. */
function bypassTargets(t: Topic) {
  const board = t.lesson.board;
  const base = baseWires(t);
  const out: { led: string; anodePin: string; source: E }[] = [];
  for (const ledId of specOf(t).seriesResistorFor) {
    const led = specOf(t).polarized.find((p) => p.componentId === ledId)!;
    const anodeWire = base.find((w) => touches(w, ledId) && endOn(w, ledId).pinName === led.anode);
    if (!anodeWire) continue;
    const res = otherEnd(anodeWire, ledId);
    const resType = t.lesson.components.find((c) => c.id === res.componentId)?.type;
    if (resType !== 'wokwi-resistor') continue;
    const otherTerm = res.pinName === '1' ? '2' : '1';
    const srcWire = base.find((w) => touches(w, res.componentId) && endOn(w, res.componentId).pinName === otherTerm);
    if (!srcWire) continue;
    const source = otherEnd(srcWire, res.componentId);
    if (source.componentId !== board || BOARD_GND[board].includes(source.pinName)) continue;
    const cathodeWire = base.find((w) => touches(w, ledId) && endOn(w, ledId).pinName === led.cathode);
    const c = cathodeWire && otherEnd(cathodeWire, ledId);
    if (!c || c.componentId !== board || !BOARD_GND[board].includes(c.pinName)) continue;
    out.push({ led: ledId, anodePin: led.anode, source });
  }
  return out;
}

const isPowerName = (p: string) => /^(3\.?3V|3V3|VIN|AREF|IOREF|RESET|EN|VP|VN|5V)/.test(p);
const movableIdx = (t: Topic) => {
  const board = t.lesson.board;
  return baseWires(t)
    .map((w, i) => ({ w, i }))
    .filter(({ w }) => {
      const b = w.start.componentId === board ? w.start : w.end.componentId === board ? w.end : undefined;
      const o = b === w.start ? w.end : w.start;
      return !!b && o.componentId !== board && !BOARD_GND[board].includes(b.pinName) && !BOARD_5V[board].includes(b.pinName);
    })
    .map(({ i }) => i);
};

/** short: the board has at least one 5V pad and one ground pad. */
const shortable = (t: Topic) => BOARD_5V[t.lesson.board].length > 0 && BOARD_GND[t.lesson.board].length > 0;

/** disconnected: a required non-board component that has wires. */
const removable = (t: Topic) =>
  specOf(t).requiredComponents.filter((id) => id !== t.lesson.board && baseWires(t).some((w) => touches(w, id)));

const pick = (pred: (t: Topic) => boolean) => TOPICS.filter(pred);

describe('Property 17: each wiring mistake is detected', () => {
  it('has applicable topics for every mutation kind', () => {
    expect(pick((t) => reversedTargets(t).length > 0).length).toBeGreaterThan(5);
    expect(pick((t) => bypassTargets(t).length > 0).length).toBeGreaterThan(5);
    expect(pick((t) => movableIdx(t).length > 0).length).toBeGreaterThan(10);
    expect(pick(shortable).length).toBeGreaterThan(10);
    expect(pick((t) => removable(t).length > 0).length).toBeGreaterThan(10);
  });

  it('reversing an LED gives reversed', () => {
    const arb = fc.constantFrom(...pick((t) => reversedTargets(t).length > 0)).chain((t) =>
      fc.record({ t: fc.constant(t), led: fc.constantFrom(...reversedTargets(t)) }),
    );
    fc.assert(
      fc.property(arb, ({ t, led }) => {
        const flip = (e: E): E => (e.componentId === led ? { ...e, pinName: e.pinName === 'A' ? 'C' : e.pinName === 'C' ? 'A' : e.pinName } : e);
        const r = check(t, baseWires(t).map((w) => mk(flip(w.start), flip(w.end))));
        expect(r.complete).toBe(false);
        expect(r.mistakes.some((m) => m.kind === 'reversed' && m.componentId === led), JSON.stringify(r)).toBe(true);
      }),
      { numRuns: 150 },
    );
  });

  it('bypassing the series resistor gives missingResistor', () => {
    const arb = fc.constantFrom(...pick((t) => bypassTargets(t).length > 0)).chain((t) =>
      fc.record({ t: fc.constant(t), target: fc.constantFrom(...bypassTargets(t)) }),
    );
    fc.assert(
      fc.property(arb, ({ t, target }) => {
        const ledType = target.led;
        const base = baseWires(t);
        const anodeWire = base.find((w) => touches(w, ledType) && endOn(w, ledType).pinName === target.anodePin)!;
        const resId = otherEnd(anodeWire, ledType).componentId;
        const kept = base.filter((w) => !touches(w, resId));
        const wires = [...kept, mk(target.source, { componentId: ledType, pinName: target.anodePin })];
        const r = check(t, wires);
        expect(r.complete).toBe(false);
        expect(r.mistakes.some((m) => m.kind === 'missingResistor' && m.componentId === ledType), JSON.stringify(r)).toBe(true);
      }),
      { numRuns: 150 },
    );
  });

  it('moving a required wire to another digital pin gives wrongPin naming the expected pin', () => {
    const arb = fc.constantFrom(...pick((t) => movableIdx(t).length > 0)).chain((t) => {
      const board = t.lesson.board;
      const used = new Set(baseWires(t).flatMap((w) => [w.start, w.end]).filter((e) => e.componentId === board).map((e) => e.pinName));
      const spare = BOARD_PINS[board].filter((p) => !used.has(p) && !BOARD_GND[board].includes(p) && !isPowerName(p));
      return fc.record({ t: fc.constant(t), idx: fc.constantFrom(...movableIdx(t)), to: fc.constantFrom(...spare) });
    });
    fc.assert(
      fc.property(arb, ({ t, idx, to }) => {
        const board = t.lesson.board;
        const base = baseWires(t);
        const w = base[idx];
        const from = w.start.componentId === board ? w.start : w.end;
        const moved = mk(w.start === from ? { componentId: board, pinName: to } : w.start, w.end === from ? { componentId: board, pinName: to } : w.end);
        const wires = base.map((x, i) => (i === idx ? moved : x));
        const expected = specOf(t).required
          .flatMap((rc) => [rc.a, rc.b])
          .find((g) => g.anyOf.some((p) => p.componentId === board && p.pin === from.pinName))!.label;
        const r = check(t, wires);
        expect(r.complete).toBe(false);
        expect(r.mistakes.some((m) => m.kind === 'wrongPin' && m.expected === expected), `${expected} ${JSON.stringify(r)}`).toBe(true);
      }),
      { numRuns: 150 },
    );
  });

  it('adding a 5V to GND wire gives short', () => {
    const arb = fc.constantFrom(...pick(shortable)).chain((t) =>
      fc.record({
        t: fc.constant(t),
        v: fc.constantFrom(...BOARD_5V[t.lesson.board]),
        g: fc.constantFrom(...BOARD_GND[t.lesson.board]),
        at: fc.nat(),
      }),
    );
    fc.assert(
      fc.property(arb, ({ t, v, g, at }) => {
        const board = t.lesson.board;
        const base = baseWires(t);
        const i = at % (base.length + 1);
        const extra = mk({ componentId: board, pinName: v }, { componentId: board, pinName: g });
        const r = check(t, [...base.slice(0, i), extra, ...base.slice(i)]);
        expect(r.complete).toBe(false);
        expect(r.mistakes.some((m) => m.kind === 'short'), JSON.stringify(r)).toBe(true);
      }),
      { numRuns: 150 },
    );
  });

  it('removing every wire of a required component gives disconnected', () => {
    const arb = fc.constantFrom(...pick((t) => removable(t).length > 0)).chain((t) =>
      fc.record({ t: fc.constant(t), id: fc.constantFrom(...removable(t)) }),
    );
    fc.assert(
      fc.property(arb, ({ t, id }) => {
        const r = check(t, baseWires(t).filter((w) => !touches(w, id)));
        expect(r.complete).toBe(false);
        expect(r.mistakes.some((m) => m.kind === 'disconnected' && m.componentId === id), JSON.stringify(r)).toBe(true);
      }),
      { numRuns: 150 },
    );
  });
});
