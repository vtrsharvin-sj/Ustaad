// @vitest-environment jsdom
// Task 22.1: a Tamil and a Hindi quiz render in the tutor with translated prompt, options, feedback and XP,
// while answers are still graded exactly as in English.
// Validates: Requirements 9.1, 9.4, 16.6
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
import { TutorPanel } from '../../ustaad/components/Tutor/TutorPanel';
import { UstaadI18nProvider } from '../../ustaad/i18n/UstaadI18nProvider';
import { setUstaadLanguage } from '../../ustaad/i18n/instance';
import { lessonSession } from '../../ustaad/services/lessonSession';
import { progressStore } from '../../ustaad/services/progressStore';
import { getLesson } from '../../ustaad/lessons';
import { resetAiStatusForTests } from '../../ustaad/services/aiStatus';
import { markAvailable } from '../../ustaad/services/aiStatusStore';
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement;
let root: Root;
const q = (s: string) => host.querySelector(s) as HTMLElement | null;
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const click = async (el: Element | null) => { expect(el).not.toBeNull(); await act(async () => { (el as HTMLElement).click(); }); await flush(); };
const quizStep = (id: string) => getLesson(id)!.steps.findIndex((s) => s.type === 'quiz');
async function open(id: string) {
  await act(async () => { await lessonSession.start(id, quizStep(id)); });
  await flush();
}
beforeEach(async () => {
  localStorage.clear();
  sessionStorage.clear();
  resetAiStatusForTests();
  markAvailable();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(async () => {
  act(() => root.unmount());
  host.remove();
  await setUstaadLanguage('en-IN');
});
async function mount(lang: 'ta-IN' | 'hi-IN') {
  await setUstaadLanguage(lang);
  await act(async () => { root.render(<UstaadI18nProvider><TutorPanel fill /></UstaadI18nProvider>); });
}

describe('localised quiz in the tutor', () => {
  it('Tamil multiple choice: translated prompt, options, wrong-answer feedback, then the right answer and XP', async () => {
    await mount('ta-IN');
    await open('l3');
    const card = q('[data-testid="quiz-card"]')!;
    expect(card.textContent).toContain('setup()-க்கும் loop()-க்கும் என்ன வித்தியாசம்?');
    expect(q('[data-testid="choice-a"]')!.textContent).toContain('ஒருமுறை ஓடும்');
    expect(q('[data-testid="quiz-english"]')).toBeNull();
    // b is wrong in English, and wrong here: the ids did not change.
    await click(q('[data-testid="choice-b"]'));
    await click(q('[data-testid="check-answer"]'));
    expect(q('[data-testid="quiz-feedback"]')!.getAttribute('data-correct')).toBe('false');
    expect(q('[data-testid="quiz-retry-hint"]')!.textContent).toContain('ஒருமுறை மட்டும் செய்யும் அமைப்புக்கானது');
    expect(q('[data-testid="quiz-explanation"]')!.textContent).toContain('setup() ஒருமுறை ஓடி');
    expect(q('[data-testid="quiz-concept"]')!.textContent).toContain('setup() மற்றும் loop()');
    await click(q('[data-testid="quiz-retry"]'));
    await click(q('[data-testid="choice-a"]'));
    await click(q('[data-testid="check-answer"]'));
    expect(q('[data-testid="quiz-feedback"]')!.getAttribute('data-correct')).toBe('true');
    await vi.waitFor(() => expect(q('[data-testid="quiz-xp"]')!.getAttribute('data-xp')).toBe('10'));
    expect(q('[data-testid="quiz-xp"]')!.textContent).toContain('+10 XP');
    expect(progressStore.getSnapshot().doc.events.filter((e) => e.k === 'quiz' && e.key === `l3#${quizStep('l3')}`)).toHaveLength(1);
  });

  it('Hindi true or false shows सही / गलत and grades the same as English', async () => {
    await mount('hi-IN');
    await open('l2');
    expect(q('[data-testid="quiz-card"]')!.textContent).toContain('LED को बिना रेज़िस्टर');
    expect(q('[data-testid="choice-true"]')!.textContent).toContain('सही');
    expect(q('[data-testid="choice-false"]')!.textContent).toContain('गलत');
    await click(q('[data-testid="choice-false"]'));
    await click(q('[data-testid="check-answer"]'));
    expect(q('[data-testid="quiz-feedback"]')!.getAttribute('data-correct')).toBe('true');
    expect(q('[data-testid="quiz-explanation"]')!.textContent).toContain('रेज़िस्टर करंट को सीमित करता है');
  });

  it('a fill-in answer is still typed in English code', async () => {
    await mount('hi-IN');
    await open('l4');
    const input = q('input.ustaad-fill-input') as HTMLInputElement;
    expect(q('[data-testid="quiz-card"]')!.textContent).toContain('एक सेकंड रुकें');
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '1000');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await click(q('[data-testid="check-answer"]'));
    expect(q('[data-testid="quiz-feedback"]')!.getAttribute('data-correct')).toBe('true');
  });

  it('the module assessment (l10) runs in Hindi', async () => {
    await mount('hi-IN');
    await open('l10');
    expect(q('[data-testid="assessment-position"]')).not.toBeNull();
    expect(q('[data-testid="quiz-card"]')!.textContent).toContain('LED को रेज़िस्टर की ज़रूरत क्यों होती है?');
    await click(q('[data-testid="choice-b"]')); // the right option
    await click(q('[data-testid="quiz-submit"]'));
    expect(q('[data-testid="quiz-explanation"]')!.textContent).toContain('रेज़िस्टर करंट को सुरक्षित मात्रा');
  });
});
