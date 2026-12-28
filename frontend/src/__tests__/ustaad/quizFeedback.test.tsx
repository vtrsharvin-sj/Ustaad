// @vitest-environment jsdom
// Task 13.5: feedback after a graded answer (why, concept, XP actually awarded, next action), retry and review,
// and the module assessment mounted in the tutor. Real quiz data, the real progress store.
// Validates: Requirements 16.6, 16.7, 17.2, 23.5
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
import { progressStore } from '../../ustaad/services/progressStore';
import { getLesson } from '../../ustaad/lessons';
import { resetAiStatusForTests } from '../../ustaad/services/aiStatus';
import { markAvailable, markUnavailable } from '../../ustaad/services/aiStatusStore';
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement;
let root: Root;
const q = (s: string) => host.querySelector(s) as HTMLElement | null;
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const click = async (el: Element | null) => { expect(el).not.toBeNull(); await act(async () => { (el as HTMLElement).click(); }); await flush(); };
const quizStep = (id: string) => getLesson(id)!.steps.findIndex((s) => s.type === 'quiz');
const quizEvents = (id: string) => progressStore.getSnapshot().doc.events.filter((e) => e.k === 'quiz' && e.key === `${id}#${quizStep(id)}`);
async function open(id: string) {
  await act(async () => { await lessonSession.start(id, quizStep(id)); });
  await flush();
}
const type = async (el: HTMLElement, v: string) => act(async () => {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, v);
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
beforeEach(async () => {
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
describe('quiz feedback', () => {
  it('a correct answer shows why, the concept and the XP the store awarded; reopening shows "already earned"', async () => {
    await open('l2'); // true/false: "an LED straight between 5V and GND is safe" -> false
    await click(q('[data-testid="choice-false"]'));
    await click(q('[data-testid="check-answer"]'));
    const fb = q('[data-testid="quiz-feedback"]')!;
    expect(fb.getAttribute('aria-live')).toBe('polite');
    expect(q('[data-testid="quiz-explanation"]')!.textContent).toContain('limits the current');
    expect(q('[data-testid="quiz-concept"]')!.textContent).toContain('Concept: Current limiting');
    await vi.waitFor(() => expect(q('[data-testid="quiz-xp"]')!.getAttribute('data-xp')).toBe('10'));
    expect(q('[data-testid="quiz-xp"]')!.textContent).toContain('+10 XP');
    expect(quizEvents('l2')).toHaveLength(1);
    // Reopen the same step: the answer can be given again, and nothing more is awarded.
    await open('l2');
    expect(q('[data-testid="quiz-feedback"]')).toBeNull();
    await click(q('[data-testid="choice-false"]'));
    await click(q('[data-testid="quiz-submit"]'));
    await vi.waitFor(() => expect(q('[data-testid="quiz-xp"]')!.getAttribute('data-xp')).toBe('0'));
    expect(q('[data-testid="quiz-xp"]')!.textContent).toContain('Already earned');
    expect(q('[data-testid="quiz-xp"]')!.textContent).not.toContain('+');
    expect(quizEvents('l2')).toHaveLength(1);
  });
  it('a wrong answer shows the hint, Try again clears it and Review the concept goes to the teaching step without XP', async () => {
    await open('l3'); // multiple choice; the right option is the first
    const before = progressStore.getSnapshot().doc.events.length;
    await click(q('[data-testid="choice-b"]'));
    await click(q('[data-testid="check-answer"]'));
    expect(q('[data-testid="quiz-feedback"]')!.getAttribute('data-correct')).toBe('false');
    expect(q('[data-testid="quiz-retry-hint"]')!.textContent).toContain('one-time configuration');
    expect(q('[data-testid="quiz-explanation"]')!.textContent).toContain('setup() runs one time');
    expect(q('[data-testid="quiz-xp"]')).toBeNull();
    expect(q('[data-testid="quiz-why"]')).not.toBeNull(); // AI is available: the optional chip is offered
    await click(q('[data-testid="quiz-retry"]'));
    expect(q('[data-testid="quiz-feedback"]')).toBeNull();
    await click(q('[data-testid="choice-c"]'));
    await click(q('[data-testid="check-answer"]'));
    await click(q('[data-testid="quiz-review"]'));
    expect(lessonSession.getSnapshot().step).toBe(1);
    expect(lessonSession.getSnapshot().machine.done[quizStep('l3')]).toBe(false);
    expect(progressStore.getSnapshot().doc.events.length).toBe(before);
  });
  it('the AI chip is absent when the AI is unavailable', async () => {
    await open('l5');
    await act(async () => { markUnavailable('insufficient_credits'); });
    await click(q('[data-testid="choice-a"]'));
    await click(q('[data-testid="check-answer"]'));
    expect(q('[data-testid="quiz-feedback"]')).not.toBeNull();
    expect(q('[data-testid="quiz-why"]')).toBeNull();
    expect(q('[data-testid="quiz-retry"]')).not.toBeNull();
  });
});
describe('module assessment in the tutor', () => {
  const answerQ = async (kind: 'mcq' | 'fill' | 'mistake' | 'open' | 'practical', right: boolean) => {
    if (kind === 'mcq') await click(q(right ? '[data-testid="choice-b"]' : '[data-testid="choice-a"]'));
    if (kind === 'mistake') await click(q(right ? '[data-testid="choice-c"]' : '[data-testid="choice-a"]'));
    if (kind === 'fill') await type(q('input.ustaad-fill-input')!, right ? 'OUTPUT' : 'INPUT');
    if (kind === 'open') await type(q('textarea.ustaad-quiz-input')!, right ? 'It limits the current' : 'zzz');
    if (kind === 'practical') await click(q('[data-testid="practical-check"]'));
    if (kind !== 'practical') await click(q('[data-testid="quiz-submit"]'));
    await flush();
    await click(q('[data-testid="assessment-next"]'));
  };
  it('fails first (no XP, keyword note offline), restarts, then passes at 80% and awards the quiz XP once', async () => {
    await open('l10');
    await act(async () => { markUnavailable('insufficient_credits'); });
    expect(q('[data-testid="assessment-position"]')!.textContent).toBe('Question 1 of 5');
    expect((q('[data-testid="check-answer"]'))).toBeNull(); // the footer has no Check answer for an assessment
    await answerQ('mcq', false);
    await answerQ('practical', false); // no circuit in this test: the validator says incomplete
    await answerQ('fill', false);
    await answerQ('mistake', false);
    await type(q('textarea.ustaad-quiz-input')!, 'zzz');
    await click(q('[data-testid="quiz-submit"]'));
    expect(host.textContent).toContain('keyword check was used'); // the offline note is kept
    expect(q('[data-testid="quiz-feedback"]')).not.toBeNull();
    await click(q('[data-testid="assessment-next"]'));
    expect(q('[data-testid="assessment-result"]')!.textContent).toContain('Not passed yet');
    expect(quizEvents('l10')).toHaveLength(0);
    expect(lessonSession.getSnapshot().machine.done[quizStep('l10')]).toBe(false);
    // Retry the whole assessment: answers are cleared.
    await click(q('[data-testid="assessment-restart"]'));
    expect(q('[data-testid="assessment-position"]')!.textContent).toBe('Question 1 of 5');
    await answerQ('mcq', true);
    await answerQ('practical', false);
    await answerQ('fill', true);
    await answerQ('mistake', true);
    await type(q('textarea.ustaad-quiz-input')!, 'It limits the current');
    await click(q('[data-testid="quiz-submit"]'));
    await click(q('[data-testid="assessment-next"]'));
    expect(q('[data-testid="assessment-score"]')!.textContent).toContain('4 of 5');
    await vi.waitFor(() => expect(q('[data-testid="quiz-xp"]')!.getAttribute('data-xp')).toBe('10'));
    expect(quizEvents('l10')).toHaveLength(1);
    expect(lessonSession.getSnapshot().machine.done[quizStep('l10')]).toBe(true);
    expect(api.scoreQuiz).not.toHaveBeenCalled();
  });
});
