// Pure lesson state machine (design: Lesson engine, Lesson state machine).
// No React, DOM, fetch, storage or data-module imports. Step types are passed in by `start`.
import type { StepType } from './types';

export type ProgressEvent =
  | { k: 'step'; key: string; assisted: boolean }
  | { k: 'quiz'; key: string }
  | { k: 'lesson'; key: string };

/** How a wire step is completed: 'build' by drawing the wires, 'inspect' by acknowledging a pre-wired circuit. */
export type WireMode = 'build' | 'inspect' | null;
export type LessonEvent =
  | { t: 'start'; lessonId: string; requestId: number; stepTypes: StepType[]; step?: number; wireModes?: WireMode[] }
  /** Explicit learner acknowledgement ("Got it") of the current explain step. */
  | { t: 'acknowledge' }
  /** Silently marks steps already earned in saved progress. Never emits and never un-completes a step. */
  | { t: 'hydrate'; lessonId: string; done: boolean[]; assisted: boolean[]; review: boolean }
  | { t: 'loaded'; requestId: number }
  | { t: 'goto'; step: number }
  | { t: 'circuitStatus'; complete: boolean }
  | { t: 'compiled'; ok: boolean }
  | { t: 'runStarted' }
  | { t: 'quizGraded'; correct: boolean }
  | { t: 'solutionRevealed' }
  | { t: 'hintRequested' };

export type LessonStatus = 'idle' | 'loading' | 'ready';

export interface LessonState {
  status: LessonStatus;
  activeLessonId: string | null;
  pendingRequestId: number | null;
  stepTypes: StepType[];
  /** Per step: the wire mode of a wire step, otherwise null. A missing mode behaves like 'build'. */
  wireModes: WireMode[];
  step: number;
  done: boolean[];
  assisted: boolean[];
  solutionShown: boolean[];
  hintLevel: number[];
  /** Result of the most recent compile in this lesson. */
  lastCompileOk: boolean;
  lessonComplete: boolean;
  /** The topic was completed before: reviewing it records nothing. */
  review: boolean;
}

export interface ReduceResult {
  state: LessonState;
  emitted: ProgressEvent[];
}

export const initialLessonState: LessonState = {
  status: 'idle',
  activeLessonId: null,
  pendingRequestId: null,
  stepTypes: [],
  wireModes: [],
  step: 0,
  done: [],
  assisted: [],
  solutionShown: [],
  hintLevel: [],
  lastCompileOk: false,
  lessonComplete: false,
  review: false,
};

export function isPracticalStep(type: StepType): boolean {
  return type !== 'explain';
}

/** 'next' once the current step is done; 'preview' while its objective (or acknowledgement) is unmet. */
export function canAdvanceLabel(state: LessonState): 'next' | 'preview' {
  const type = state.stepTypes[state.step];
  if (type === undefined) return 'preview';
  return state.done[state.step] ? 'next' : 'preview';
}

/** Forward navigation requires every preceding step to be complete. */
export function canNavigateTo(state: LessonState, index: number): boolean {
  return Number.isInteger(index) && index >= 0 && index <= state.stepTypes.length &&
    state.done.slice(0, index).length === index && state.done.slice(0, index).every(Boolean);
}

const none = (state: LessonState): ReduceResult => ({ state, emitted: [] });

/** Marks the current step done (if not already) and emits progress events. */
function completeStep(state: LessonState, withQuiz: boolean): ReduceResult {
  const i = state.step;
  if (state.done[i]) return none(state);
  const lessonId = state.activeLessonId as string;
  const assistedNow = state.solutionShown[i] === true;
  const done = state.done.slice();
  const assisted = state.assisted.slice();
  done[i] = true;
  assisted[i] = assistedNow;
  if (state.review) {
    const lessonComplete = done.every(Boolean);
    return { state: { ...state, done, assisted, lessonComplete }, emitted: [] };
  }
  const emitted: ProgressEvent[] = [{ k: 'step', key: `${lessonId}#${i}`, assisted: assistedNow }];
  if (withQuiz) emitted.push({ k: 'quiz', key: `${lessonId}#${i}` });
  const lessonComplete = done.length > 0 && done.every(Boolean);
  if (lessonComplete && !state.lessonComplete) emitted.push({ k: 'lesson', key: lessonId });
  return { state: { ...state, done, assisted, lessonComplete }, emitted };
}

export function reduce(state: LessonState, event: LessonEvent): ReduceResult {
  if (event.t === 'start') {
    const n = event.stepTypes.length;
    const step = Math.min(Math.max(event.step ?? 0, 0), Math.max(n - 1, 0));
    return {
      state: {
        status: 'loading',
        activeLessonId: event.lessonId,
        pendingRequestId: event.requestId,
        stepTypes: event.stepTypes.slice(),
        wireModes: Array.from({ length: n }, (_, i) => event.wireModes?.[i] ?? null),
        step,
        done: new Array<boolean>(n).fill(false),
        assisted: new Array<boolean>(n).fill(false),
        solutionShown: new Array<boolean>(n).fill(false),
        hintLevel: new Array<number>(n).fill(0),
        lastCompileOk: false,
        lessonComplete: false,
        review: false,
      },
      emitted: [],
    };
  }

  if (event.t === 'loaded') {
    if (state.status !== 'loading' || event.requestId !== state.pendingRequestId) return none(state);
    return none({ ...state, status: 'ready', pendingRequestId: null });
  }

  if (event.t === 'hydrate') {
    if (state.activeLessonId !== event.lessonId || state.stepTypes.length === 0) return none(state);
    const done = state.done.map((d, i) => d || event.review || event.done[i] === true);
    const assisted = state.assisted.map((a, i) => a || (event.assisted[i] === true && done[i]));
    return none({ ...state, done, assisted, review: state.review || event.review, lessonComplete: done.every(Boolean) });
  }

  // Everything else needs a loaded lesson.
  if (state.status !== 'ready' || state.stepTypes.length === 0) return none(state);
  const type = state.stepTypes[state.step];

  switch (event.t) {
    case 'goto': {
      if (!Number.isInteger(event.step) || event.step < 0 || event.step >= state.stepTypes.length) {
        return none(state);
      }
      if (event.step > state.step && !canNavigateTo(state, event.step)) return none(state);
      return none({ ...state, step: event.step }); // navigation never completes a step
    }
    case 'acknowledge':
      return type === 'explain' || (type === 'wire' && state.wireModes[state.step] === 'inspect')
        ? completeStep(state, false)
        : none(state);
    case 'circuitStatus':
      // A pre-wired ('inspect') step is never completed by the circuit: the learner acknowledges it.
      return event.complete && type === 'wire' && state.wireModes[state.step] !== 'inspect'
        ? completeStep(state, false)
        : none(state);
    case 'compiled': {
      const next = state.lastCompileOk === event.ok ? state : { ...state, lastCompileOk: event.ok };
      return event.ok && type === 'code' ? completeStep(next, false) : none(next);
    }
    case 'runStarted':
      return type === 'run' && state.lastCompileOk ? completeStep(state, false) : none(state);
    case 'quizGraded':
      return event.correct && type === 'quiz' ? completeStep(state, true) : none(state);
    case 'solutionRevealed': {
      if (state.solutionShown[state.step]) return none(state);
      const solutionShown = state.solutionShown.slice();
      solutionShown[state.step] = true;
      return none({ ...state, solutionShown });
    }
    case 'hintRequested': {
      const hintLevel = state.hintLevel.slice();
      hintLevel[state.step] = Math.min(3, (hintLevel[state.step] ?? 0) + 1);
      return none({ ...state, hintLevel });
    }
    default:
      return none(state);
  }
}
