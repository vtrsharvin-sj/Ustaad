// Progressive hints (task 9.12; design: Hint system; Requirements 15.1-15.7).
// Pure TypeScript: no React, DOM, fetch or storage. Hint text is deterministic and
// needs no AI. Wire steps use the authored hints of lessons/circuits.ts.
//
//   level 0  no hint asked
//   level 1  concept           (what idea the step is about)
//   level 2  component or line (which part, pin or code line to look at)
//   level 3  exact action      (also emits a highlight target for the overlay or editor)
//   solution only after level 3, only through an explicit reveal; the step becomes Assisted

import { keyLines } from './keyLines';
import type { LessonV2, PinRef, StepV2 } from './types';
import type { ValidationResult } from './circuitValidator';
import { getStepCircuit } from '../lessons/circuits';

export const MAX_HINT_LEVEL = 3;

export type HintLevel = 0 | 1 | 2 | 3;

export interface HintState {
  level: HintLevel;
  solutionShown: boolean;
}

export const initialHintState: HintState = { level: 0, solutionShown: false };

/** Asks for the next hint. `limit` (1..3) is the most hints the Wiring_Difficulty allows; default 3. */
export function request(state: HintState, limit: number = MAX_HINT_LEVEL): HintState {
  const cap = Math.min(MAX_HINT_LEVEL, Math.max(0, Math.floor(limit)));
  if (state.level >= cap) return state;
  return { ...state, level: (state.level + 1) as HintLevel };
}

export function canRevealSolution(state: HintState): boolean {
  return state.level === MAX_HINT_LEVEL && !state.solutionShown;
}

export interface RevealResult {
  state: HintState;
  /** True when the solution became visible now. */
  revealed: boolean;
  /** Set when the reveal was refused. */
  error?: 'hint-3-required' | 'already-shown';
}

/** The solution is shown only when the learner has seen all three hints and asks for it. */
export function revealSolution(state: HintState): RevealResult {
  if (state.solutionShown) return { state, revealed: false, error: 'already-shown' };
  if (state.level !== MAX_HINT_LEVEL) return { state, revealed: false, error: 'hint-3-required' };
  return { state: { ...state, solutionShown: true }, revealed: true };
}

// ── Highlight effect (emitted at level 3) ────────────────────────────────────

export type HintTarget =
  | {
      kind: 'pins';
      connectionId: string;
      /** Every pin that satisfies each end (for example all GND pads). */
      a: PinRef[];
      b: PinRef[];
      /** The pair to ring when only one pin per end is drawn. */
      preferred: [PinRef, PinRef];
      label: string;
    }
  | { kind: 'line'; line: number }
  | { kind: 'none' };

/**
 * Where hint 3 points. Wire steps: the first required connection that is still missing
 * (or the first one when no validation is available). Code steps: the first key line.
 */
export function highlightFor(lesson: LessonV2, stepIndex: number, validation?: ValidationResult): HintTarget {
  const step = lesson.steps[stepIndex];
  if (!step) return { kind: 'none' };
  if (step.type === 'wire') {
    const circuit = getStepCircuit(lesson.id, stepIndex);
    const required = circuit?.spec.required ?? step.circuit?.required ?? [];
    const missingId = validation?.connections.find((c) => c.status === 'missing')?.id;
    const conn = (missingId ? required.find((r) => r.id === missingId) : undefined) ?? (validation ? undefined : required[0]);
    if (!conn || conn.a.anyOf.length === 0 || conn.b.anyOf.length === 0) return { kind: 'none' };
    return {
      kind: 'pins',
      connectionId: conn.id,
      a: conn.a.anyOf,
      b: conn.b.anyOf,
      preferred: [conn.a.anyOf[0], conn.b.anyOf[0]],
      label: `${conn.a.label} → ${conn.b.label}`,
    };
  }
  if (step.type === 'code') {
    const line = keyLines(lesson.code)[0];
    return line ? { kind: 'line', line } : { kind: 'none' };
  }
  return { kind: 'none' };
}

// ── Hint text ────────────────────────────────────────────────────────────────

export interface HintContent {
  hints: [string, string, string];
  solution: string;
}

function firstSentence(text: string, max = 160): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  const m = clean.match(/^.*?[.!?](?:\s|$)/);
  const s = (m ? m[0] : clean).trim();
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}

function genericHints(lesson: LessonV2, step: StepV2): HintContent {
  const idea = firstSentence(step.content);
  if (step.type === 'code') {
    const lines = keyLines(lesson.code);
    const line = lines[0];
    const text = line ? (lesson.code.split(/\r?\n/)[line - 1] ?? '').trim() : '';
    return {
      hints: [
        `This step is about "${step.heading}". Key idea: ${idea}`,
        line
          ? `Look at line ${line} of the sketch: ${text}`
          : 'Look at the setup() and loop() functions in the sketch.',
        line
          ? `Click the code editor, check line ${line} against the step text, then press Run to compile.`
          : 'Click the code editor, compare the sketch with the step text, then press Run to compile.',
      ],
      solution: `Use this sketch, then press Run:\n${lesson.code.slice(0, 1200)}`,
    };
  }
  if (step.type === 'run') {
    return {
      hints: [
        `This step is about "${step.heading}". Key idea: ${idea}`,
        'Find the Run button in the top bar. The sketch must compile before the simulation starts.',
        'Press Run now, then watch the circuit and the Serial Monitor for the result described in the step.',
      ],
      solution: 'Press Run. If the code did not compile, open the console, fix the error it shows, then press Run again.',
    };
  }
  if (step.type === 'quiz') {
    const keys = (step.keywords ?? []).filter((k) => k.trim().length > 1);
    return {
      hints: [
        `The question is about "${step.heading}". Re-read that idea in your own words first.`,
        'Split the question into parts. Find the exact part, pin or value it asks about.',
        keys.length
          ? `A good answer mentions: ${keys.slice(0, 3).join(', ')}.`
          : 'Answer in one or two full sentences and name the exact part or value.',
      ],
      solution: keys.length
        ? `A complete answer mentions: ${keys.join(', ')}. Re-read the step, then write it in your own words.`
        : 'Re-read the step text. The answer is stated there. Write it in your own words.',
    };
  }
  return {
    hints: [
      `This step is about "${step.heading}". Key idea: ${idea}`,
      'Re-read the step text and find the part or term it names.',
      'When you have read it, press "Got it".',
    ],
    solution: step.content,
  };
}

/** Authored hints first (step.hints, then circuits.ts for wire steps), else deterministic generic hints. */
export function buildHintContent(lesson: LessonV2, stepIndex: number): HintContent | null {
  const step = lesson.steps[stepIndex];
  if (!step) return null;
  const circuit = step.type === 'wire' ? getStepCircuit(lesson.id, stepIndex) : undefined;
  const generic = genericHints(lesson, step);
  const hints = step.hints ?? circuit?.hints ?? generic.hints;
  const solution = step.solution ?? circuit?.solution ?? generic.solution;
  return { hints, solution };
}

/** Explain steps have nothing to hint at: they only need "Got it". */
export function stepOffersHints(step: StepV2 | undefined): boolean {
  return !!step && step.type !== 'explain';
}

export const hintKey = (lessonId: string, step: number): string => `${lessonId}#${step}`;
