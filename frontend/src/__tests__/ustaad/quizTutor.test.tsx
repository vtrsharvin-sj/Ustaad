// @vitest-environment jsdom
// Task 13.1: the tutor's quiz area is the QuizCard. A correct answer reports quizGraded (the lesson engine awards the
// XP), a wrong one awards nothing, and deterministic kinds never call the AI.
// Validates: Requirements 16.1, 16.2, 16.4, 16.5, 17.1
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
vi.mock('../../ustaad/services/topicWorkspace', () => ({
  topicWorkspace: { load: async () => true, reset: async () => true, flush: async () => {} },
}));
vi.mock('../../ustaad/services/lessonLauncher', () => ({ loadLessonIntoWorkspace: async () => true, openLessonPicker: () => {} }));
vi.mock('../../ustaad/services/api', async (orig) => {
  const real = await orig<typeof import('../../ustaad/services/api')>();
  return { ...real, chat: vi.fn(async () => 'hint'), health: vi.fn(async () => true), scoreQuiz: vi.fn(async () => ({ correct: true, score: 1 })), stt: vi.fn() };
});
import * as api from '../../ustaad/services/api';
import { TutorPanel } from '../../ustaad/components/Tutor/TutorPanel';
import { UstaadI18nProvider } from '../../ustaad/i18n/UstaadI18nProvider';
import { setUstaadLanguage } from '../../ustaad/i18n/instance';
import { lessonSession } from '../../ustaad/services/lessonSession';
import { getLesson } from '../../ustaad/lessons';
import { resetAiStatusForTests } from '../../ustaad/services/aiStatus';
import { markAvailable } from '../../ustaad/services/aiStatusStore';
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement;
let root: Root;
const q = (s: string) => host.querySelector(s) as HTMLElement | null;
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const click = async (el: Element | null) => { expect(el).not.toBeNull(); await act(async () => { (el as HTMLElement).click(); }); await flush(); };
/** Each test uses its own topic: completed steps persist in the progress store between tests. */
let LESSON = 'l1';
const stepIndex = () => { const l = getLesson(LESSON)!; return l.steps.findIndex((s) => s.type === 'quiz'); };
const done = (i: number) => !!lessonSession.getSnapshot().machine.done[i];
/** Opens the topic at its quiz step. The quiz is the real data from lessons/quizzes.ts. */
async function openWith(lessonId: string) {
  LESSON = lessonId;
  const i = stepIndex();
  await act(async () => { await lessonSession.start(LESSON, i); });
  await flush();
  return i;
}beforeEach(async () => {
  localStorage.clear();
  sessionStorage.clear();
  resetAiStatusForTests();
  markAvailable();
  vi.mocked(api.scoreQuiz).mockClear();
  vi.mocked(api.chat).mockClear();
  await setUstaadLanguage('en-IN');
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => { root.render(<UstaadI18nProvider><TutorPanel fill /></UstaadI18nProvider>); });
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});
describe('tutor quiz area (QuizCard)', () => {
  it('a wrong choice awards nothing and calls no AI; a correct one completes the step', async () => {
    const i = await openWith('l1'); // real data: a multiple-choice question, the right option is "b"
    expect(q('[data-testid="quiz-card"][data-kind="mcq"]')).not.toBeNull();
    expect((q('[data-testid="check-answer"]') as HTMLButtonElement).disabled).toBe(true); // no choice yet
    await click(q('[data-testid="choice-a"]'));
    await click(q('[data-testid="check-answer"]'));
    expect(done(i)).toBe(false);
    expect(q('[data-testid="choice-a"]')!.getAttribute('data-state')).toBe('incorrect');
    expect(api.scoreQuiz).not.toHaveBeenCalled();
    expect(api.chat).not.toHaveBeenCalled();
    await click(q('[data-testid="choice-b"]'));
    await click(q('[data-testid="check-answer"]'));
    expect(done(i)).toBe(true);
    expect(api.scoreQuiz).not.toHaveBeenCalled();
    expect(api.chat).not.toHaveBeenCalled();
    expect(host.textContent).toContain('Correct');
  });
  it('dispatches quizGraded{correct:true} once for a correct answer and never for a wrong one', async () => {
    const spy = vi.spyOn(lessonSession, 'dispatch');
    try {
      await openWith('l4'); // real data: fill in the code, the answer is 1000
      const input = q('input.ustaad-fill-input') as HTMLInputElement;
      const set = async (v: string) => act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, v); input.dispatchEvent(new Event('input', { bubbles: true })); });
      await set('500');
      await click(q('[data-testid="check-answer"]'));
      expect(spy.mock.calls.filter(([e]) => e.t === 'quizGraded')).toHaveLength(0);
      await set('1000');
      await click(q('[data-testid="check-answer"]'));
      expect(spy.mock.calls.filter(([e]) => e.t === 'quizGraded' && e.correct === true)).toHaveLength(1);
    } finally {
      spy.mockRestore();
    }
  });
});