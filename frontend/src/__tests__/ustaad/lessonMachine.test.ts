import { describe, expect, it } from 'vitest';
import {
  canAdvanceLabel,
  initialLessonState,
  isPracticalStep,
  reduce,
  type LessonEvent,
  type LessonState,
  type ProgressEvent,
} from '../../ustaad/core/lessonMachine';
import type { StepType } from '../../ustaad/core/types';

function run(events: LessonEvent[], from: LessonState = initialLessonState) {
  let state = from;
  const emitted: ProgressEvent[] = [];
  for (const e of events) {
    const r = reduce(state, e);
    state = r.state;
    emitted.push(...r.emitted);
  }
  return { state, emitted };
}

const start = (stepTypes: StepType[], requestId = 1, lessonId = 'l1'): LessonEvent => ({
  t: 'start',
  lessonId,
  requestId,
  stepTypes,
});

describe('lessonMachine', () => {
  it('loading and navigating never complete an explain step', () => {
    const { state, emitted } = run([
      start(['explain', 'wire', 'explain']),
      { t: 'loaded', requestId: 1 },
      { t: 'goto', step: 2 },
      { t: 'goto', step: 0 },
      { t: 'goto', step: 1 },
    ]);
    expect(state.done).toEqual([false, false, false]);
    expect(emitted).toEqual([]);
    expect(canAdvanceLabel({ ...state, step: 0 })).toBe('preview');
  });
  it('acknowledge completes only the current explain step, once', () => {
    const a = run([start(['explain', 'wire', 'explain']), { t: 'loaded', requestId: 1 }, { t: 'acknowledge' }, { t: 'acknowledge' }]);
    expect(a.state.done).toEqual([true, false, false]);
    expect(a.emitted).toEqual([{ k: 'step', key: 'l1#0', assisted: false }]);
    expect(canAdvanceLabel(a.state)).toBe('next');
    const b = run([{ t: 'goto', step: 1 }, { t: 'acknowledge' }], a.state);
    expect(b.state.done).toEqual([true, false, false]);
    expect(b.emitted).toEqual([]);
  });
  it('acknowledge before the lesson is loaded does nothing', () => {
    const { state, emitted } = run([start(['explain']), { t: 'acknowledge' }]);
    expect(state.done).toEqual([false]);
    expect(emitted).toEqual([]);
  });
  it('the topic event is emitted only when the last step is genuinely done', () => {
    const a = run([start(['explain', 'explain']), { t: 'loaded', requestId: 1 }, { t: 'acknowledge' }, { t: 'goto', step: 1 }]);
    expect(a.emitted.some((e) => e.k === 'lesson')).toBe(false);
    const b = run([{ t: 'acknowledge' }], a.state);
    expect(b.emitted).toEqual([
      { k: 'step', key: 'l1#1', assisted: false },
      { k: 'lesson', key: 'l1' },
    ]);
  });
  it('hydrate silently restores earned steps and never emits', () => {
    const s = run([start(['explain', 'explain']), { t: 'loaded', requestId: 1 }]).state;
    const r = run([{ t: 'hydrate', lessonId: 'l1', done: [true, false], assisted: [false, false], review: false }], s);
    expect(r.state.done).toEqual([true, false]);
    expect(r.emitted).toEqual([]);
    const other = run([{ t: 'hydrate', lessonId: 'zz', done: [true, true], assisted: [], review: true }], s);
    expect(other.state.done).toEqual([false, false]);
  });
  it('review of a completed topic emits nothing', () => {
    const s = run([start(['explain', 'wire']), { t: 'loaded', requestId: 1 }]).state;
    const h = run([{ t: 'hydrate', lessonId: 'l1', done: [], assisted: [], review: true }], s);
    expect(h.state.review).toBe(true);
    expect(h.state.done).toEqual([true, true]);
    const r = run([{ t: 'acknowledge' }, { t: 'circuitStatus', complete: true }], h.state);
    expect(r.emitted).toEqual([]);
  });  it('wire step completes only on circuitStatus.complete', () => {
    const { state, emitted } = run([
      start(['wire']),
      { t: 'loaded', requestId: 1 },
      { t: 'circuitStatus', complete: false },
      { t: 'compiled', ok: true },
    ]);
    expect(state.done).toEqual([false]);
    expect(emitted).toEqual([]);
    const r = run([{ t: 'circuitStatus', complete: true }], state);
    expect(r.state.done).toEqual([true]);
    expect(r.emitted).toEqual([
      { k: 'step', key: 'l1#0', assisted: false },
      { k: 'lesson', key: 'l1' },
    ]);
    expect(canAdvanceLabel(r.state)).toBe('next');
  });

  it('code step completes only on a clean compile', () => {
    const base = run([start(['code']), { t: 'loaded', requestId: 1 }, { t: 'compiled', ok: false }]);
    expect(base.state.done).toEqual([false]);
    expect(run([{ t: 'compiled', ok: true }], base.state).state.done).toEqual([true]);
  });

  it('run step needs a clean compile before runStarted', () => {
    const a = run([start(['run']), { t: 'loaded', requestId: 1 }, { t: 'runStarted' }]);
    expect(a.state.done).toEqual([false]);
    const b = run([
      start(['code', 'run']),
      { t: 'loaded', requestId: 1 },
      { t: 'compiled', ok: true },
      { t: 'goto', step: 1 },
      { t: 'runStarted' },
    ]);
    expect(b.state.done).toEqual([true, true]);
    expect(b.state.lessonComplete).toBe(true);
    const c = run([
      start(['run']),
      { t: 'loaded', requestId: 1 },
      { t: 'compiled', ok: true },
      { t: 'compiled', ok: false },
      { t: 'runStarted' },
    ]);
    expect(c.state.done).toEqual([false]);
  });

  it('quiz step completes only on a correct grade and emits step and quiz events', () => {
    const a = run([
      start(['quiz']),
      { t: 'loaded', requestId: 1 },
      { t: 'quizGraded', correct: false },
      { t: 'hintRequested' },
    ]);
    expect(a.state.done).toEqual([false]);
    expect(a.emitted).toEqual([]);
    const b = run([{ t: 'quizGraded', correct: true }], a.state);
    expect(b.emitted).toEqual([
      { k: 'step', key: 'l1#0', assisted: false },
      { k: 'quiz', key: 'l1#0' },
      { k: 'lesson', key: 'l1' },
    ]);
  });

  it('solution revealed before objective marks the step assisted', () => {
    const { state, emitted } = run([
      start(['wire']),
      { t: 'loaded', requestId: 1 },
      { t: 'solutionRevealed' },
      { t: 'circuitStatus', complete: true },
    ]);
    expect(state.assisted).toEqual([true]);
    expect(emitted[0]).toEqual({ k: 'step', key: 'l1#0', assisted: true });
  });

  it('emits each event once; repeated objective events add nothing', () => {
    const { emitted } = run([
      start(['wire']),
      { t: 'loaded', requestId: 1 },
      { t: 'circuitStatus', complete: true },
      { t: 'circuitStatus', complete: true },
    ]);
    expect(emitted).toHaveLength(2);
  });

  it('ignores a stale loaded event', () => {
    const { state } = run([start(['explain'], 1), start(['explain'], 2, 'l2'), { t: 'loaded', requestId: 1 }]);
    expect(state.status).toBe('loading');
    expect(state.done).toEqual([false]);
  });

  it('a superseding start discards the previous lesson state', () => {
    const { state, emitted } = run([
      start(['wire'], 1, 'l1'),
      { t: 'loaded', requestId: 1 },
      { t: 'circuitStatus', complete: true },
      start(['code', 'run'], 2, 'l2'),
      { t: 'loaded', requestId: 2 },
    ]);
    expect(state.activeLessonId).toBe('l2');
    expect(state.status).toBe('ready');
    expect(state.done).toEqual([false, false]);
    expect(state.lessonComplete).toBe(false);
    expect(emitted.every((e) => e.key.startsWith('l1'))).toBe(true);
  });

  it('ignores events before the lesson is loaded', () => {
    const { state, emitted } = run([start(['wire']), { t: 'circuitStatus', complete: true }]);
    expect(state.done).toEqual([false]);
    expect(emitted).toEqual([]);
  });

  it('isPracticalStep', () => {
    expect(isPracticalStep('explain')).toBe(false);
    for (const t of ['wire', 'code', 'run', 'quiz'] as const) expect(isPracticalStep(t)).toBe(true);
  });
});
