// Task 9.12: progressive hint machine, hint content and highlight target.
// Validates: Requirements 15.1, 15.2, 15.3, 15.4, 15.5, 15.6, 15.7
import { describe, expect, it } from 'vitest';
import {
  buildHintContent,
  canRevealSolution,
  highlightFor,
  initialHintState,
  request,
  revealSolution,
  stepOffersHints,
} from '../../ustaad/core/hintMachine';
import { validateCircuit } from '../../ustaad/core/circuitValidator';
import { netsFromWires } from '../../ustaad/services/netAdapter';
import { getLesson } from '../../ustaad/lessons';
import { getStepCircuit } from '../../ustaad/lessons/circuits';

const l2 = getLesson('l2')!;
const wireIdx = l2.steps.findIndex((s) => s.type === 'wire');

describe('hint machine', () => {
  it('raises the level one hint at a time and caps at 3', () => {
    let s = initialHintState;
    const seen: number[] = [];
    for (let i = 0; i < 5; i++) {
      s = request(s);
      seen.push(s.level);
    }
    expect(seen).toEqual([1, 2, 3, 3, 3]);
  });

  it('respects a smaller difficulty limit', () => {
    let s = initialHintState;
    for (let i = 0; i < 5; i++) s = request(s, 2);
    expect(s.level).toBe(2);
  });

  it('refuses the solution before hint 3 and leaves the state unchanged', () => {
    const s = request(initialHintState);
    const res = revealSolution(s);
    expect(res.revealed).toBe(false);
    expect(res.error).toBe('hint-3-required');
    expect(res.state).toBe(s);
    expect(canRevealSolution(s)).toBe(false);
  });

  it('reveals the solution once, after hint 3', () => {
    let s = initialHintState;
    for (let i = 0; i < 3; i++) s = request(s);
    expect(canRevealSolution(s)).toBe(true);
    const res = revealSolution(s);
    expect(res.revealed).toBe(true);
    expect(res.state.solutionShown).toBe(true);
    expect(revealSolution(res.state).error).toBe('already-shown');
  });

  it('offers no hints on explain steps', () => {
    expect(stepOffersHints(l2.steps.find((s) => s.type === 'explain'))).toBe(false);
    expect(stepOffersHints(l2.steps[wireIdx])).toBe(true);
  });
});

describe('hint content', () => {
  it('uses the authored circuit hints and solution for a wire step', () => {
    const authored = getStepCircuit('l2', wireIdx)!;
    const c = buildHintContent(l2, wireIdx)!;
    expect(c.hints).toEqual(authored.hints);
    expect(c.solution).toBe(authored.solution);
  });

  it('builds three non-empty deterministic hints for every non-explain step of every topic', () => {
    for (let n = 1; n <= 50; n++) {
      const lesson = getLesson(`l${n}`)!;
      lesson.steps.forEach((step, i) => {
        if (!stepOffersHints(step)) return;
        const a = buildHintContent(lesson, i)!;
        const b = buildHintContent(lesson, i)!;
        expect(a).toEqual(b);
        expect(a.hints.every((h) => h.trim().length > 0)).toBe(true);
        expect(a.solution.trim().length).toBeGreaterThan(0);
      });
    }
  });

  it('names a code line in the generic hints of a code step', () => {
    const lesson = getLesson('l3')!;
    const i = lesson.steps.findIndex((s) => s.type === 'code');
    expect(i).toBeGreaterThanOrEqual(0);
    expect(buildHintContent(lesson, i)!.hints[1]).toMatch(/line \d+/);
  });
});

describe('hint 3 highlight', () => {
  it('points at the first required connection when nothing is wired', () => {
    const spec = getStepCircuit('l2', wireIdx)!.spec;
    const result = validateCircuit(netsFromWires([]), spec);
    const target = highlightFor(l2, wireIdx, result);
    expect(target.kind).toBe('pins');
    if (target.kind === 'pins') expect(target.connectionId).toBe(spec.required[0].id);
  });

  it('skips connections that are already satisfied', () => {
    const circuit = getStepCircuit('l2', wireIdx)!;
    const spec = circuit.spec;
    const first = circuit.learnerWires[0];
    const result = validateCircuit(netsFromWires([first]), spec);
    const target = highlightFor(l2, wireIdx, result);
    expect(target.kind === 'pins' && target.connectionId).toBe(spec.required[1].id);
  });

  it('points at a key line for code steps and nowhere for quiz steps', () => {
    const lesson = getLesson('l3')!;
    const code = lesson.steps.findIndex((s) => s.type === 'code');
    expect(highlightFor(lesson, code).kind).toBe('line');
    const quiz = lesson.steps.findIndex((s) => s.type === 'quiz');
    if (quiz >= 0) expect(highlightFor(lesson, quiz).kind).toBe('none');
  });
});
