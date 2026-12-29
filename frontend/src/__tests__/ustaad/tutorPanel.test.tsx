// @vitest-environment jsdom
// Task 11.11: the tutor panel renders structured steps, shows only relevant quick actions, keeps the main-action
// rules (explicit "Got it", Preview next step), and handles chat failure, retry and cancel.
// Validates: Requirements 14.1, 14.2, 14.3, 14.5, 14.6, 23.5
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';

vi.mock('../../ustaad/services/topicWorkspace', () => ({
  topicWorkspace: { load: async () => true, reset: async () => true, flush: async () => {} },
}));
vi.mock('../../ustaad/services/lessonLauncher', () => ({ loadLessonIntoWorkspace: async () => true, openLessonPicker: () => {} }));
vi.mock('../../ustaad/services/api', async (orig) => {
  const real = await orig<typeof import('../../ustaad/services/api')>();
  return { ...real, chat: vi.fn(), health: vi.fn(async () => true), scoreQuiz: vi.fn(async () => ({ correct: false, score: 0 })), stt: vi.fn() };
});

import * as api from '../../ustaad/services/api';
import { AiError } from '../../ustaad/services/api';
import { TutorPanel } from '../../ustaad/components/Tutor/TutorPanel';
import { UstaadI18nProvider } from '../../ustaad/i18n/UstaadI18nProvider';
import { setUstaadLanguage } from '../../ustaad/i18n/instance';
import { startAt } from './lessonTestHelpers';
import { lessonSession } from '../../ustaad/services/lessonSession';
import { progressStore } from '../../ustaad/services/progressStore';
import { defaultProgressDoc } from '../../ustaad/services/storage/migrations';
import { LESSONS, getLesson } from '../../ustaad/lessons';
import { classifyTopic } from '../../ustaad/core/layout';
import { getStepCircuit } from '../../ustaad/lessons/circuits';
import { resetAiStatusForTests } from '../../ustaad/services/aiStatus';
import { markAvailable, markOffline, markUnavailable } from '../../ustaad/services/aiStatusStore';
import type { StepType } from '../../ustaad/core/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const chat = vi.mocked(api.chat);
let host: HTMLDivElement;
let root: Root;

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const q = (sel: string) => host.querySelector(sel);
const qa = (sel: string) => [...host.querySelectorAll(sel)];
const click = async (el: Element | null) => {
  expect(el).not.toBeNull();
  await act(async () => { (el as HTMLElement).click(); });
};
const chipActions = () => qa('[data-testid="quick-actions"] [data-action]').map((b) => b.getAttribute('data-action'));

/** First topic and step index with this step type (and, for wire steps, a circuit the learner builds). */
function find(type: StepType, accept: (lessonId: string, i: number) => boolean = () => true): { id: string; step: number } {
  for (const l of LESSONS) {
    const i = l.steps.findIndex((s, idx) => s.type === type && accept(l.id, idx));
    if (i >= 0 && classifyTopic(l) !== 'assessment') return { id: l.id, step: i };
  }
  throw new Error(`no ${type} step`);
}

async function open(id: string, step: number) {
  await progressStore.init();
  const doc = progressStore.getSnapshot().doc;
  await progressStore.replaceDoc({
    ...doc,
    events: [...doc.events, ...Array.from({ length: step }, (_, i) => ({
      k: 'step' as const, key: `${id}#${i}` as `${string}#${number}`, at: '2026-01-01T00:00:00Z', assisted: false,
    }))],
  });
  await act(async () => { await startAt(id, step); });
  await flush();
}

beforeEach(async () => {
  localStorage.clear();
  sessionStorage.clear();
  await progressStore.init();
  await progressStore.replaceDoc(defaultProgressDoc());
  resetAiStatusForTests();
  markAvailable();
  chat.mockReset();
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

describe('StepCard', () => {
  it('shows the actual quiz and its controls without legacy typing instructions', async () => {
    await open('l2', 3);
    expect(q('.u-tutor__text')).toBeNull();
    expect(host.textContent).not.toMatch(/type your answer/i);
    expect(qa('[data-testid="quiz-card"] [role="radio"]')).toHaveLength(2);
    expect(q('[data-testid="quiz-card"]')?.textContent).toContain('Connecting an LED straight');
    await click(q('[data-testid="choice-false"]'));
    await click(q('[data-testid="check-answer"]'));
    await flush();
    expect(q('[data-testid="quiz-feedback"]')).not.toBeNull();
  });

  it('shows the step as structured text: heading, paragraphs and a bullet list', async () => {
    await open('l1', 0);
    expect(q('.u-tutor__heading')!.textContent).toBe(getLesson('l1')!.steps[0].heading);
    expect(q('.u-tutor__text p')).not.toBeNull();
    const items = qa('.u-tutor__list li').map((li) => li.textContent);
    expect(items.length).toBeGreaterThanOrEqual(2);
    expect(items.join(' ')).toMatch(/ANODE/);
    // Not one dense paragraph: the bullets are not inside the paragraph text.
    expect(q('.u-tutor__text p')!.textContent).not.toMatch(/CATHODE/);
  });

  it('shows source code in a monospace block that is not translated', async () => {
    const hit = LESSONS.flatMap((l) => l.steps.map((s, i) => ({ l, s, i }))).find(({ s }) => s.type === 'explain' && s.content.includes('void setup() {'))!;
    await open(hit.l.id, hit.i);
    const pre = q('pre.u-tutor__code');
    expect(pre).not.toBeNull();
    expect(pre!.textContent).toContain('void setup() {');
    expect(pre!.getAttribute('translate')).toBe('no');
    expect(q('.u-tutor__text')!.textContent).toContain('setup() finishes first');
  });

  it('marks calls like loop() inline as code', async () => {
    const hit = LESSONS.flatMap((l) => l.steps.map((s, i) => ({ l, s, i }))).find(({ s }) => s.type === 'explain' && /\bsetup\(\) finishes first/.test(s.content))!;
    await open(hit.l.id, hit.i);
    expect(qa('.u-tutor__code-inline').map((c) => c.textContent)).toContain('setup()');
  });
});

describe('main action and navigation', () => {
  it('requires Got it before offering Next', async () => {
    // Progress is kept between tests in this file, so this step is used by this test only.
    const e = LESSONS.find((l) => l.id !== 'l1' && l.steps[0].type === 'explain')!;
    await open(e.id, 0);
    expect(q('[data-testid="got-it"]')).not.toBeNull();
    expect(q('[data-testid="next-step"]')).toBeNull();
    await click(q('[data-testid="got-it"]'));
    await flush();
    expect(q('[data-testid="got-it"]')).toBeNull();
    expect(q('[data-testid="step-complete"]')).not.toBeNull();
    expect(q('[data-testid="next-step"]')!.textContent).toContain('Next step');
    // Next is now the main button
    expect(q('[data-testid="next-step"]')!.classList.contains('ustaad-next-btn')).toBe(true);
  });

  it('cannot navigate forward before completing the current step', async () => {
    await open('l1', 0);
    await act(async () => { lessonSession.goto(1); });
    expect(lessonSession.getSnapshot().step).toBe(0);
    expect(q('[data-testid="next-step"]')).toBeNull();
    await flush();
    expect(q('[data-testid="step-complete"]')).toBeNull();
    expect(q('[data-testid="got-it"]')).not.toBeNull();
  });

  it('offers Check my circuit as the main action on a wire step the learner builds', async () => {
    const w = find('wire', (id, i) => getStepCircuit(id, i)?.mode === 'build');
    await open(w.id, w.step);
    expect(q('[data-testid="check-circuit"]')).not.toBeNull();
    expect(qa('[data-testid="check-circuit"]')).toHaveLength(1); // the checklist's own button is hidden
    expect(q('[data-testid="next-step"]')).toBeNull();
  });

  it('shows the live activity and the AI state in the status strip', async () => {
    await open('l1', 0);
    expect(q('.u-tutor__activity')!.textContent).toContain('Reading');
    expect(q('[data-testid="ai-pill"]')!.textContent).toContain('AI ready');
    await act(async () => { markOffline(); });
    expect(q('[data-testid="ai-pill"]')!.textContent).toContain('AI offline');
  });
});

describe('quick actions are relevant to the step', () => {
  it('explain steps: only "Explain simply"', async () => {
    await open('l1', 0);
    expect(chipActions()).toEqual(['explainSimply']);
  });

  it('wire steps: Show me where, no code action; the circuit check is the main button', async () => {
    const w = find('wire', (id, i) => getStepCircuit(id, i)?.mode === 'build');
    await open(w.id, w.step);
    const a = chipActions();
    expect(a).toContain('showWhere');
    expect(a).not.toContain('explainCode');
    expect(a).not.toContain('checkCircuit'); // already the main button
  });

  it('code steps: Explain this code, no circuit check', async () => {
    const c = find('code');
    await open(c.id, c.step);
    const a = chipActions();
    expect(a).toContain('explainCode');
    expect(a).not.toContain('checkCircuit');
    expect(a).not.toContain('showWhere');
  });

  it('quiz steps: a hint chip but no code or circuit help', async () => {
    const z = find('quiz');
    await open(z.id, z.step);
    const a = chipActions();
    expect(a).toContain('hint');
    expect(a).not.toContain('explainCode');
    expect(a).not.toContain('checkCircuit');
  });

  it('sends a teaching prompt and shows the chip label, not the prompt, in the thread', async () => {
    chat.mockResolvedValue('Think of the resistor as a gate.');
    await open('l1', 0);
    await click(q('[data-action="explainSimply"]'));
    await flush();
    expect(chat).toHaveBeenCalledTimes(1);
    expect(qa('[data-role="user"]').map((m) => m.textContent)).toEqual([expect.stringContaining('Explain simply')]);
    expect(qa('[data-role="ai"]').pop()!.textContent).toContain('Think of the resistor as a gate.');
  });

  it('disables AI chips when the AI is offline but keeps the lesson usable', async () => {
    await open('l1', 0);
    await act(async () => { markOffline(); });
    expect((q('[data-action="explainSimply"]') as HTMLButtonElement).disabled).toBe(true);
    expect(q('[data-testid="got-it"]')).not.toBeNull();
    expect(q('[data-testid="ai-status-notice"]')).not.toBeNull();
  });
});

describe('chat: failure, retry and cancel', () => {
  const type = async (text: string) => {
    const ta = q('textarea.u-tutor__textarea') as HTMLTextAreaElement;
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
      set.call(ta, text);
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };

  it('keeps the learner\'s message when the AI fails and Try again re-sends it', async () => {
    chat.mockRejectedValueOnce(new AiError('server')).mockResolvedValueOnce('Here you go.');
    await open('l1', 0);
    await type('What is a resistor?');
    await click(q('button[aria-label="Send message"]'));
    await flush();
    expect(qa('[data-role="user"]')).toHaveLength(1);
    expect(q('[data-role="system"]')!.textContent).toContain('The AI tutor had a problem');
    await click(q('[data-testid="chat-retry"]'));
    await flush();
    expect(chat).toHaveBeenCalledTimes(2);
    expect(String(chat.mock.calls[1][0].message)).toContain('What is a resistor?');
    expect(qa('[data-role="user"]')).toHaveLength(1); // not duplicated
    expect(qa('[data-role="system"]')).toHaveLength(0);
    expect(qa('[data-role="ai"]').pop()!.textContent).toContain('Here you go.');
  });

  it('shows a Cancel button while a reply is pending and stops the request', async () => {
    let signal!: AbortSignal;
    chat.mockImplementation((_req, opts) => new Promise((_res, rej) => {
      signal = opts!.signal!;
      signal.addEventListener('abort', () => rej(new AiError('aborted')));
    }));
    await open('l1', 0);
    await type('Why?');
    await click(q('button[aria-label="Send message"]'));
    expect(q('[data-pending="true"]')).not.toBeNull();
    await click(q('[data-testid="chat-cancel"]'));
    await flush();
    expect(signal.aborted).toBe(true);
    expect(q('[data-pending="true"]')).toBeNull();
    expect(q('[data-role="system"]')!.textContent).toContain('cancelled');
    expect(q('[data-testid="chat-retry"]')).not.toBeNull();
  });

  it('drops a reply that belongs to a step the learner has left', async () => {
    let resolve!: (s: string) => void;
    chat.mockImplementation(() => new Promise<string>((r) => { resolve = r; }));
    await open('l1', 0);
    await type('Tell me more');
    await click(q('button[aria-label="Send message"]'));
    await act(async () => { lessonSession.acknowledge(); lessonSession.goto(1); });
    await act(async () => { resolve('late answer'); });
    await flush();
    expect(host.textContent).not.toContain('late answer');
  });
});

describe('composer', () => {
  it('has a visible label tied to the textarea and named, keyboard-reachable buttons', async () => {
    await open('l1', 0);
    const ta = q('textarea.u-tutor__textarea') as HTMLTextAreaElement;
    const label = q(`label[for="${ta.id}"]`);
    expect(label?.textContent).toBe('Ask Ustaad');
    for (const b of qa('.u-tutor__composer button')) {
      expect(b.getAttribute('aria-label') || b.textContent).toBeTruthy();
      expect((b as HTMLButtonElement).tabIndex).toBeGreaterThanOrEqual(0);
    }
    expect(q('[data-testid="mic"]')!.getAttribute('aria-pressed')).toBe('false');
  });

  it('sends with Enter and adds a line with Shift+Enter; Send is disabled when empty', async () => {
    chat.mockResolvedValue('ok');
    await open('l1', 0);
    const send = q('button[aria-label="Send message"]') as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    const ta = q('textarea.u-tutor__textarea') as HTMLTextAreaElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(ta, 'hello');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => { ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true, cancelable: true })); });
    expect(chat).not.toHaveBeenCalled();
    await act(async () => { ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); });
    await flush();
    expect(chat).toHaveBeenCalledTimes(1);
    expect(ta.value).toBe('');
  });

  it('exposes the conversation as a polite live region', async () => {
    await open('l1', 0);
    const log = q('[data-testid="chat-thread"]')!;
    expect(log.getAttribute('role')).toBe('log');
    expect(log.getAttribute('aria-live')).toBe('polite');
  });
});

describe('AI unavailable (task 11.14)', () => {
  it('grades a quiz in the browser while the AI is down, offers no AI chip, and asks the tutor nothing', async () => {
    const score = vi.mocked(api.scoreQuiz);
    score.mockClear();
    await open('l1', 3); // real data: multiple choice, the right option is "b"
    await act(async () => { markUnavailable('insufficient_credits'); });
    await act(async () => { (q('[data-testid="choice-a"]') as HTMLElement).click(); });
    await act(async () => { (q('[data-testid="check-answer"]') as HTMLElement).click(); });
    await flush();
    expect(score).not.toHaveBeenCalled();
    expect(chat).not.toHaveBeenCalled(); // no automatic "explain my mistake" call while the AI is down
    expect(q('[data-testid="quiz-feedback"]')).not.toBeNull();
    expect(q('[data-testid="quiz-why"]')).toBeNull();
    await act(async () => { (q('[data-testid="quiz-retry"]') as HTMLElement).click(); });
    await act(async () => { (q('[data-testid="choice-b"]') as HTMLElement).click(); });
    await act(async () => { (q('[data-testid="check-answer"]') as HTMLElement).click(); });
    await flush();
    expect(q('[data-testid="ai-status-notice"]')).not.toBeNull();
    expect(qa('[data-testid="ai-status-notice"]')).toHaveLength(1);
    expect(host.textContent).toContain('Correct');
  });

  it('a chat failure caused by an outage keeps the message and does not repeat the cause', async () => {
    chat.mockRejectedValueOnce(new AiError('unavailable', { code: 'insufficient_credits' }));
    await open('l1', 0);
    const ta = q('textarea.u-tutor__textarea') as HTMLTextAreaElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(ta, 'Why 220 ohm?');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await click(q('button[aria-label="Send message"]'));
    await flush();
    expect(qa('[data-role="user"]').map((m) => m.textContent)).toEqual([expect.stringContaining('Why 220 ohm?')]);
    expect(q('[data-role="system"]')!.textContent).toContain('Message not sent');
    expect(q('[data-testid="chat-retry"]')).not.toBeNull();
  });
});
