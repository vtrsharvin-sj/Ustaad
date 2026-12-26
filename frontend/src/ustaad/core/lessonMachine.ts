// Pure lesson state machine (design: Lesson engine, Lesson state machine).
// No React, DOM, fetch, storage or data-module imports. Step types are passed in by `start`.
import type { StepType } from './types';

export type ProgressEvent =
  | { k: 'step'; key: string; assisted: boolean }
  | { k: 'quiz'; key: string }
  | { k: 'lesson'; key: string };

export type LessonEvent =
  | { t: 'start'; lessonId: string; requestId: number; stepTypes: StepType[]; step?: number }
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
  step: number;
  done: boolean[];
  assisted: boolean[];
  solutionShown: boolean[];
  hintLevel: number[];
  /** Result of the most recent compile in this lesson. */
  lastCompileOk: boolean;
  lessonComplete: boolean;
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
  step: 0,
  done: [],
  assisted: [],
  solutionShown: [],
  hintLevel: [],
  lastCompileOk: false,
  lessonComplete: false,
};

export function isPracticalStep(type: StepType): boolean {
  return type !== 'explain';
}

/** 'next' when the current step is finished (or needs no work); 'preview' while its objective is unmet. */
export function canAdvanceLabel(state: LessonState): 'next' | 'preview' {
  const type = state.stepTypes[state.step];
  if (type === undefined) return 'preview';
  if (!isPracticalStep(type)) return 'next';
  return state.done[state.step] ? 'next' : 'preview';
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
  const emitted: ProgressEvent[] = [{ k: 'step', key: `${lessonId}#${i}`, assisted: assistedNow }];
  if (withQuiz) emitted.push({ k: 'quiz', key: `${lessonId}#${i}` });
  const lessonComplete = done.length > 0 && done.every(Boolean);
  if (lessonComplete && !state.lessonComplete) emitted.push({ k: 'lesson', key: lessonId });
  return { state: { ...state, done, assisted, lessonComplete }, emitted };
}

/** Visiting an explain step completes it. */
function visit(state: LessonState): ReduceResult {
  return state.stepTypes[state.step] === 'explain' ? completeStep(state, false) : none(state);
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
        step,
        done: new Array<boolean>(n).fill(false),
        assisted: new Array<boolean>(n).fill(false),
        solutionShown: new Array<boolean>(n).fill(false),
        hintLevel: new Array<number>(n).fill(0),
        lastCompileOk: false,
        lessonComplete: false,
      },
      emitted: [],
    };
  }

  if (event.t === 'loaded') {
    if (state.status !== 'loading' || event.requestId !== state.pendingRequestId) return none(state);
    return visit({ ...state, status: 'ready', pendingRequestId: null });
  }

  // Everything else needs a loaded lesson.
  if (state.status !== 'ready' || state.stepTypes.length === 0) return none(state);
  const type = state.stepTypes[state.step];

  switch (event.t) {
    case 'goto': {
      if (!Number.isInteger(event.step) || event.step < 0 || event.step >= state.stepTypes.length) {
        return none(state);
      }
      return visit({ ...state, step: event.step });
    }
    case 'circuitStatus':
      return event.complete && type === 'wire' ? completeStep(state, false) : none(state);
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
