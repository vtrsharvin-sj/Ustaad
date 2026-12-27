// "Check my circuit" and "Show me where" answers for the tutor thread (task 11.12).
// Both come from the deterministic validator: no AI, no network, no progress. The verdict only reports; a build
// step is completed by the live circuit service when the circuit is correct, never by this text.
import type { ValidationResult } from '../../core/circuitValidator';
import { highlightFor, type HintTarget } from '../../core/hintMachine';
import type { LessonV2 } from '../../core/types';
import { getStepCircuit } from '../../lessons/circuits';
import { describeMistake, visibleMistakes, type TFn } from '../WiringGuide/feedback';

export interface Verdict {
  tone: 'good' | 'bad' | 'info';
  text: string;
}

/** What the validator says about the open wire step, in the learner's language. */
export function circuitVerdict(t: TFn, lesson: LessonV2, step: number, result: ValidationResult | null): Verdict {
  const circuit = getStepCircuit(lesson.id, step);
  if (!circuit || !result) return { tone: 'info', text: t('tutor.chat.noCircuit') };
  const total = result.connections.length;
  const done = result.connections.filter((c) => c.status === 'satisfied').length;
  if (result.complete) return { tone: 'good', text: t('wiringGuide.check.complete', { total }) };
  const mistakes = visibleMistakes(lesson, circuit.spec, result).slice(0, 3).map((m) => describeMistake(t, lesson, circuit.spec, m));
  return { tone: 'bad', text: [t('wiringGuide.check.progress', { done, total }), ...mistakes].join(' ') };
}

export interface WhereAnswer {
  target: HintTarget;
  /** One localized line for the thread. */
  text: string;
}

/** The next missing connection (or key line) and a one-line message. Deterministic. */
export function whereAnswer(t: TFn, lesson: LessonV2, step: number, result: ValidationResult | null): WhereAnswer {
  const target = highlightFor(lesson, step, result ?? undefined);
  if (target.kind === 'pins') return { target, text: t('tutor.chat.where', { label: target.label }) };
  if (target.kind === 'line') return { target, text: t('tutor.chat.whereLine', { line: target.line }) };
  const wire = lesson.steps[step]?.type === 'wire';
  return { target, text: wire ? t('tutor.chat.whereNone') : t('tutor.chat.whereNotHere') };
}
