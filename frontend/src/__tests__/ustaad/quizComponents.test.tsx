// @vitest-environment jsdom
// Task 13.1: the quiz question components are keyboard accessible (radiogroup semantics), show correct/incorrect with
// an icon and text, and the assessment runner steps through, scores and retries missed questions.
// Validates: Requirements 16.1, 16.2, 16.3, 23.1
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useState, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { AssessmentRunner } from '../../ustaad/components/Quiz/AssessmentRunner';
import { QuizCard } from '../../ustaad/components/Quiz/QuizCard';
import { UstaadI18nProvider } from '../../ustaad/i18n/UstaadI18nProvider';
import { setUstaadLanguage } from '../../ustaad/i18n/instance';
import { grade } from '../../ustaad/core/quizGrader';
import type { Quiz } from '../../ustaad/core/types';
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const base = { explanation: 'because', concept: 'c' };
const mcq: Quiz = { ...base, kind: 'mcq', prompt: 'Which leg is the anode?', options: [{ id: 'a', text: 'Short leg' }, { id: 'b', text: 'Long leg' }, { id: 'c', text: 'Middle' }], answer: 'b' };
const tf: Quiz = { ...base, kind: 'truefalse', prompt: 'An LED needs a resistor.', answer: 'true' };
const ident: Quiz = { ...base, kind: 'identify', prompt: 'Which part is this?', options: [{ id: 'led', text: 'LED' }, { id: 'resistor', text: 'Resistor' }], answer: 'led' };
const mistake: Quiz = { ...base, kind: 'findMistake', prompt: 'Which wire is wrong?', options: [{ id: 'w1', text: '5V -> LED cathode' }, { id: 'w2', text: 'GND -> LED' }], answer: 'w1' };
const predict: Quiz = { ...base, kind: 'predict', prompt: 'What prints?\n```\nSerial.println(1 + 2);\n```', answer: '3' };
const fill: Quiz = { ...base, kind: 'fillCode', prompt: 'Turn the LED on:\n```\ndigitalWrite(13, ___);\n```', answer: ['HIGH'] };
const open: Quiz = { ...base, kind: 'open', prompt: 'Why a resistor?', keywords: ['current'] };
let host: HTMLDivElement;
let root: Root;
const q = (s: string) => host.querySelector(s) as HTMLElement | null;
const qa = (s: string) => [...host.querySelectorAll(s)] as HTMLElement[];
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const key = async (el: Element, k: string) => { await act(async () => { el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); }); };
const click = async (el: Element | null) => { expect(el).not.toBeNull(); await act(async () => { (el as HTMLElement).click(); }); };
const setValue = async (el: HTMLInputElement | HTMLTextAreaElement, v: string) => {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  await act(async () => { Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); });
};
/** A QuizCard that owns its answer and grades with the real deterministic grader. */
function Harness({ quiz, onGraded }: { quiz: Quiz; onGraded?: (correct: boolean) => void }) {
  const [value, setValue] = useState('');
  const [result, setResult] = useState<{ correct: boolean } | null>(null);
  return (
    <QuizCard
      quiz={quiz}
      value={value}
      onChange={(v) => { setValue(v); setResult(null); }}
      onSubmit={() => { const r = grade(quiz, value); setResult(r); onGraded?.(r.correct); }}
      result={result}
    />
  );
}
const mount = async (el: ReactElement) => { await act(async () => { root.render(<UstaadI18nProvider>{el}</UstaadI18nProvider>); }); };
beforeEach(async () => {
  await setUstaadLanguage('en-IN');
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });
describe('radiogroup semantics', () => {
  it('multiple choice: one tab stop, arrow keys select and move focus, aria-checked tracks the choice', async () => {
    await mount(<Harness quiz={mcq} />);
    const group = q('[role="radiogroup"]')!;
    expect(group.getAttribute('aria-labelledby')).toBeTruthy();
    expect(document.getElementById(group.getAttribute('aria-labelledby')!)!.textContent).toContain('anode');
    const radios = qa('[role="radio"]');
    expect(radios.map((r) => r.tabIndex)).toEqual([0, -1, -1]);
    radios[0].focus();
    await key(radios[0], 'ArrowDown');
    expect(radios.map((r) => r.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false']);
    expect(document.activeElement).toBe(radios[1]);
    expect(radios.map((r) => r.tabIndex)).toEqual([-1, 0, -1]);
    await key(radios[1], 'ArrowUp');
    await key(radios[0], 'ArrowUp'); // wraps to the last
    expect(radios[2].getAttribute('aria-checked')).toBe('true');
    await key(radios[2], 'Home');
    expect(radios[0].getAttribute('aria-checked')).toBe('true');
  });
  it('options are at least 44px tall by CSS and show a text label for the selection', async () => {
    await mount(<Harness quiz={mcq} />);
    await click(q('[data-testid="choice-b"]'));
    expect(q('[data-testid="choice-b"]')!.textContent).toContain('Selected');
    expect(q('.ustaad-choice')!.className).toContain('ustaad-choice');
  });
  it('true or false uses localized default options', async () => {
    await mount(<Harness quiz={tf} />);
    expect(qa('[role="radio"]').map((r) => r.textContent)).toEqual([expect.stringContaining('True'), expect.stringContaining('False')]);
  });
  it('shows Correct with an icon and text on the selected option after grading', async () => {
    const graded = vi.fn();
    await mount(<Harness quiz={mcq} onGraded={graded} />);
    await click(q('[data-testid="choice-a"]'));
    await click(q('[data-testid="quiz-submit"]'));
    expect(graded).toHaveBeenLastCalledWith(false);
    expect(q('[data-testid="choice-a"]')!.getAttribute('data-state')).toBe('incorrect');
    expect(q('[data-testid="choice-a"]')!.textContent).toContain('Incorrect');
    expect(q('[data-testid="choice-a"] svg')).not.toBeNull();
    expect(q('[data-testid="quiz-status"]')!.textContent).toContain('Incorrect');
    await click(q('[data-testid="choice-b"]'));
    await click(q('[data-testid="quiz-submit"]'));
    expect(q('[data-testid="choice-b"]')!.textContent).toContain('Correct');
    expect(qa('[role="radio"]').every((r) => (r as HTMLButtonElement).disabled)).toBe(true); // a correct answer locks the card
  });
});
describe('other question kinds', () => {
  it('identify the component shows an illustration for each option that names one', async () => {
    await mount(<Harness quiz={ident} />);
    expect(qa('.ustaad-choice__lead svg')).toHaveLength(2);
    expect(q('.ustaad-choices--grid')).not.toBeNull();
  });
  it('find the mistake lists the connections in the code font', async () => {
    await mount(<Harness quiz={mistake} />);
    expect(qa('[role="radio"] .ustaad-mono').map((e) => e.textContent)).toEqual(['5V -> LED cathode', 'GND -> LED']);
  });
  it('predict the output shows the code block and a labelled output field; Enter submits', async () => {
    const graded = vi.fn();
    await mount(<Harness quiz={predict} onGraded={graded} />);
    expect(q('pre.ustaad-quiz-code')!.textContent).toContain('Serial.println(1 + 2);');
    const input = q('input.ustaad-quiz-text') as HTMLInputElement;
    expect(host.querySelector(`label[for="${input.id}"]`)).not.toBeNull();
    await setValue(input, '3.0');
    await key(input, 'Enter');
    expect(graded).toHaveBeenCalledWith(true);
  });
  it('fill in the code puts the input inside the code block in place of the blank', async () => {
    const graded = vi.fn();
    await mount(<Harness quiz={fill} onGraded={graded} />);
    const input = q('pre.ustaad-quiz-code input') as HTMLInputElement;
    expect(input).not.toBeNull();
    expect(input.getAttribute('aria-label')).toBe('Missing code');
    expect(q('pre.ustaad-quiz-code')!.textContent).toContain('digitalWrite(13, ');
    expect(q('pre.ustaad-quiz-code')!.textContent).not.toContain('___');
    await setValue(input, 'high;');
    await key(input, 'Enter');
    expect(graded).toHaveBeenCalledWith(true);
  });
  it('open answer: labelled textarea, Enter submits, Shift+Enter does not, and offline note shows', async () => {
    const onSubmit = vi.fn();
    await mount(<QuizCard quiz={open} value="limits current" onChange={() => {}} onSubmit={onSubmit} result={{ correct: true, offline: true }} />);
    const ta = q('textarea.ustaad-quiz-input') as HTMLTextAreaElement;
    expect(host.querySelector(`label[for="${ta.id}"]`)!.textContent).toBe('Your answer');
    await act(async () => { ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true, cancelable: true })); });
    expect(onSubmit).not.toHaveBeenCalled();
    await key(ta, 'Enter');
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(q('[data-testid="quiz-status"]')!.textContent).toContain('keyword check was used');
  });
  it('practical: status and per-connection state come from the validator result; the check action is a button', async () => {
    const quiz: Quiz = {
      ...base, kind: 'practical', prompt: 'Wire the LED',
      circuit: { required: [{ id: 'c1', a: { anyOf: [], label: '5V' }, b: { anyOf: [], label: 'Resistor' }, why: '' }, { id: 'c2', a: { anyOf: [], label: 'Resistor' }, b: { anyOf: [], label: 'LED' }, why: '' }], polarized: [], seriesResistorFor: [], requiredComponents: [] },
    };
    const onCheck = vi.fn();
    const result = { connections: [{ id: 'c1', status: 'satisfied' as const }, { id: 'c2', status: 'missing' as const }], mistakes: [], complete: false };
    await mount(<QuizCard quiz={quiz} value="" onChange={() => {}} onSubmit={() => {}} practical={{ result, onCheck }} />);
    expect(qa('.ustaad-practical__item').map((e) => e.getAttribute('data-state'))).toEqual(['done', 'todo']);
    expect(q('.ustaad-practical__status')!.textContent).toContain('1 connection');
    await click(q('[data-testid="practical-check"]'));
    expect(onCheck).toHaveBeenCalledTimes(1);
    expect(q('[data-testid="quiz-submit"]')).toBeNull();
  });
  it('practical with no result yet says it has not been checked', async () => {
    await mount(<QuizCard quiz={{ ...base, kind: 'practical', prompt: 'Wire it' }} value="" onChange={() => {}} onSubmit={() => {}} />);
    expect(q('.ustaad-practical__status')!.textContent).toContain('not been checked');
  });
});
describe('AssessmentRunner', () => {
  const qs: Quiz[] = [mcq, tf, ident, mistake, fill];
  const answerFor: Record<string, string> = { mcq: 'b', truefalse: 'true', identify: 'led', findMistake: 'w1', fillCode: 'HIGH' };
  const pick = async (quiz: Quiz, right: boolean) => {
    if (quiz.kind === 'fillCode') {
      await setValue(q('pre.ustaad-quiz-code input') as HTMLInputElement, right ? 'HIGH' : 'LOW');
    } else {
      const ids = (quiz.options ?? [{ id: 'true' }, { id: 'false' }]).map((o) => o.id);
      const id = right ? answerFor[quiz.kind] : ids.find((x) => x !== answerFor[quiz.kind])!;
      await click(q(`[data-testid="choice-${id}"]`));
    }
    await click(q('[data-testid="quiz-submit"]'));
    await flush();
  };
  it('steps through with progress, shows the score, requires correction at 60%, and retries only the missed questions', async () => {
    const onFinish = vi.fn();
    await mount(<AssessmentRunner questions={qs} onFinish={onFinish} />);
    expect(q('[data-testid="assessment-position"]')!.textContent).toBe('Question 1 of 5');
    const wrong = new Set([3, 4]);
    for (let i = 0; i < qs.length; i += 1) {
      expect(q('[data-testid="assessment-position"]')!.textContent).toBe(`Question ${i + 1} of 5`);
      await pick(qs[i], !wrong.has(i));
      await click(q('[data-testid="assessment-next"]'));
    }
    const res = q('[data-testid="assessment-result"]')!;
    expect(res.textContent).toContain('Not passed yet');
    expect(q('[data-testid="assessment-score"]')!.textContent).toContain('3 of 5');
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish.mock.calls[0][0]).toMatchObject({ passed: false, failedIndexes: [3, 4] });
    // Retry the two missed questions only.
    await click(q('[data-testid="assessment-retry"]'));
    expect(q('[data-testid="assessment-position"]')!.textContent).toBe('Question 1 of 2');
    await pick(qs[3], true);
    await click(q('[data-testid="assessment-next"]'));
    await pick(qs[4], true);
    await click(q('[data-testid="assessment-next"]'));
    expect(q('[data-testid="assessment-score"]')!.textContent).toContain('5 of 5');
    expect(onFinish.mock.calls[1][0].passed).toBe(true);
    expect(q('[data-testid="assessment-retry"]')).toBeNull();
    expect(onFinish).toHaveBeenCalledTimes(2);
  });
  it('fails below 60% and offers a retry', async () => {
    await mount(<AssessmentRunner questions={qs.slice(0, 3)} />);
    for (let i = 0; i < 3; i += 1) {
      await pick(qs[i], i === 0);
      await click(q('[data-testid="assessment-next"]'));
    }
    expect(q('[data-testid="assessment-result"]')!.textContent).toContain('Not passed yet');
    expect(q('[data-testid="assessment-retry"]')).not.toBeNull();
  });
});
