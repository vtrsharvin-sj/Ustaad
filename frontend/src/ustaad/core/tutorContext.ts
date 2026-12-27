// What the AI tutor is told about the learner's situation (task 11.12, requirement 14.4).
// Pure: the caller reads the stores and passes plain values in. The result is the backend's ChatContext.
//
// Limits keep the prompt small and the cost predictable: 20 components, 24 wires, 1500 characters of sketch,
// the last 3 compile errors and the learner's last 5 answers in this topic. No personal data is included
// (no name, no id, no progress): only the topic, the circuit and the code the learner is working on.
import type { Mistake, ValidationResult } from './circuitValidator';
import type { StepType } from './types';

export const COURSE_NAME = 'Electronics & Arduino';

export const CONTEXT_LIMITS = {
  components: 20,
  wires: 24,
  sketch: 1500,
  compileErrors: 3,
  compileErrorChars: 300,
  answers: 5,
  answerChars: 120,
  heading: 120,
  objective: 400,
  selection: 800,
  mistakes: 8,
} as const;

/** Why the learner is asking, so the tutor answers the right question. */
export type RequestKind = 'question' | 'explainSimply' | 'explainCode' | 'explainSelection' | 'why' | 'hint' | 'challenge' | 'showWhere';

export interface ChatContextPayload {
  course: string;
  module: string;
  lesson_title: string;
  step_heading: string;
  step_type: string;
  step_objective: string;
  /** Kept for older backends: heading and objective in one line. */
  current_step: string;
  board: string;
  components: string[];
  wires: string[];
  sketch: string;
  compile_error?: string;
  running: boolean;
  mistakes: string[];
  previous_answers: string[];
  lang: string;
  request_kind: RequestKind;
  selected_code?: string;
}

export interface TutorContextInput {
  lesson: { num: number; title: string; module: { num: number; title: string } } | null;
  step: { type: StepType; heading: string; content: string } | null;
  board: string;
  components: ReadonlyArray<{ id: string; metadataId: string }>;
  wires: ReadonlyArray<{ start: { componentId: string; pinName: string }; end: { componentId: string; pinName: string } }>;
  validation?: ValidationResult | null;
  sketch: string;
  /** Compile error messages, oldest first. */
  compileErrors: readonly string[];
  running: boolean;
  /** The learner's answers in this topic, oldest first. */
  previousAnswers: readonly string[];
  lang: string;
  requestKind?: RequestKind;
  /** Code the learner selected in the editor, when asking about it. */
  selection?: string;
}

const clip = (s: string, n: number): string => (s.length > n ? s.slice(0, n) : s);
const oneLine = (s: string): string => s.replace(/\s+/g, ' ').trim();

/** "reversed LED1", "wrongPin LED1 (expected 13, found 12)": names only, no free text. */
export function describeMistake(m: Mistake): string {
  const detail = m.expected || m.actual ? ` (${[m.expected && `expected ${m.expected}`, m.actual && `found ${m.actual}`].filter(Boolean).join(', ')})` : '';
  return `${m.kind} ${m.componentId}${detail}`;
}

export function buildTutorContext(i: TutorContextInput): ChatContextPayload {
  const L = CONTEXT_LIMITS;
  const errors = i.compileErrors.filter((e) => e.trim()).slice(-L.compileErrors).map((e) => clip(e.trim(), L.compileErrorChars));
  const heading = i.step ? clip(oneLine(i.step.heading), L.heading) : '';
  const objective = i.step ? clip(oneLine(i.step.content), L.objective) : '';
  const selection = i.selection?.trim();
  const ctx: ChatContextPayload = {
    course: COURSE_NAME,
    module: i.lesson ? `Module ${i.lesson.module.num}: ${i.lesson.module.title}` : '',
    lesson_title: i.lesson ? `Topic ${i.lesson.num}: ${i.lesson.title}` : '',
    step_heading: heading,
    step_type: i.step?.type ?? '',
    step_objective: objective,
    current_step: i.step ? clip(`${heading}: ${objective}`, 600) : '',
    board: i.board || 'none',
    components: i.components.slice(0, L.components).map((c) => `${c.id}(${c.metadataId})`),
    wires: i.wires.slice(0, L.wires).map((w) => `${w.start.componentId}:${w.start.pinName}→${w.end.componentId}:${w.end.pinName}`),
    sketch: clip(i.sketch, L.sketch),
    running: i.running,
    mistakes: (i.validation?.mistakes ?? []).slice(0, L.mistakes).map(describeMistake),
    previous_answers: i.previousAnswers.slice(-L.answers).map((a) => clip(oneLine(a), L.answerChars)),
    lang: i.lang,
    request_kind: i.requestKind ?? 'question',
  };
  if (errors.length) ctx.compile_error = errors.join('\n');
  if (selection) ctx.selected_code = clip(selection, L.selection);
  return ctx;
}
