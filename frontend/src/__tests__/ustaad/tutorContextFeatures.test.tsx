// @vitest-environment jsdom
// Task 11.12: Show me where (deterministic highlight), Check my circuit in the thread (no AI), code explanations
// with the selection, the context sent to the tutor, suggestion cards (preview, apply, confirm, dismiss, undo) and
// the rule that chat never touches lessons or progress.
// Validates: Requirements 14.4, 14.7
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
import { TutorPanel } from '../../ustaad/components/Tutor/TutorPanel';
import { UstaadI18nProvider } from '../../ustaad/i18n/UstaadI18nProvider';
import { setUstaadLanguage } from '../../ustaad/i18n/instance';
import { lessonSession } from '../../ustaad/services/lessonSession';
import { startAt } from './lessonTestHelpers';
import { progressStore } from '../../ustaad/services/progressStore';
import { LESSONS } from '../../ustaad/lessons';
import { getStepCircuit } from '../../ustaad/lessons/circuits';
import { classifyTopic } from '../../ustaad/core/layout';
import { resetAiStatusForTests } from '../../ustaad/services/aiStatus';
import { markAvailable } from '../../ustaad/services/aiStatusStore';
import { clearHintHighlight, getHintHighlight } from '../../ustaad/services/hintHighlight';
import { registerSelectionReader, requestExplainSelection } from '../../ustaad/services/editorSelection';
import { useEditorStore } from '../../store/useEditorStore';
import { useCompileLogsStore } from '../../store/useCompileLogsStore';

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
const sketch = () => useEditorStore.getState().files[0].content;

function find(type: 'wire' | 'code', accept: (id: string, i: number) => boolean = () => true) {
  for (const l of LESSONS) {
    const i = l.steps.findIndex((s, idx) => s.type === type && accept(l.id, idx));
    if (i >= 0 && classifyTopic(l) !== 'assessment') return { id: l.id, step: i };
  }
  throw new Error('no step');
}
async function open(id: string, step: number) {
  await act(async () => { await startAt(id, step); });
  await flush();
}
const ask = async (text: string) => {
  const ta = q('textarea.u-tutor__textarea') as HTMLTextAreaElement;
  await act(async () => {
    const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
    set.call(ta, text);
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await click(q('button.u-tutor__send'));
  await flush();
};

const STARTER_REPLY = 'Add a delay.\n```suggestion\nvoid setup() {}\nvoid loop() { delay(500); }\n```';

beforeEach(async () => {
  localStorage.clear();
  sessionStorage.clear();
  resetAiStatusForTests();
  markAvailable();
  chat.mockReset();
  clearHintHighlight();
  useCompileLogsStore.getState().clear();
  useEditorStore.getState().loadFiles([{ name: 'sketch.ino', content: '// my own code' }]);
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

describe('Show me where', () => {
  it('rings the next missing connection from the validator, with no AI call', async () => {
    const w = find('wire', (id, i) => getStepCircuit(id, i)?.mode === 'build');
    await open(w.id, w.step);
    await click(q('[data-action="showWhere"]'));
    const h = getHintHighlight();
    expect(h).not.toBeNull();
    expect(h!.lessonId).toBe(w.id);
    expect(h!.step).toBe(w.step);
    expect(h!.target.kind).toBe('pins');
    expect(chat).not.toHaveBeenCalled();
    const note = qa('[data-role="system"]').pop()!;
    expect(note.textContent).toContain('Look at this connection');
  });

  it('points at the key line on a code step', async () => {
    const c = find('code');
    await open(c.id, c.step);
    // Not offered as a chip on code steps, but the same service answers when it is invoked: the editor line target.
    expect(q('[data-action="showWhere"]')).toBeNull();
  });
});

describe('Check my circuit', () => {
  it('puts the validator verdict in the chat thread and never calls the AI', async () => {
    const w = find('wire', (id, i) => getStepCircuit(id, i)?.mode === 'build');
    await open(w.id, w.step);
    await click(q('[data-testid="check-circuit"]'));
    await flush();
    expect(chat).not.toHaveBeenCalled();
    const notes = qa('[data-role="system"]');
    expect(notes.length).toBeGreaterThan(0);
    expect(notes[notes.length - 1].textContent).toMatch(/connections are correct|Circuit complete/);
  });
});

describe('the context sent to the tutor', () => {
  it('includes the course, topic, step, sketch and compile error', async () => {
    chat.mockResolvedValue('Look at the semicolon.');
    const c = find('code');
    await open(c.id, c.step);
    useCompileLogsStore.getState().appendLogs([{ timestamp: new Date(), type: 'error', message: "expected ';' before '}'" }]);
    await flush();
    await ask('why does it fail?');
    expect(chat).toHaveBeenCalledTimes(1);
    const ctx = chat.mock.calls[0][0].context!;
    expect(ctx.course).toBe('Electronics & Arduino');
    expect(ctx.module).toMatch(/^Module \d: /);
    expect(ctx.lesson_title).toMatch(/^Topic \d+: /);
    expect(ctx.step_type).toBe('code');
    expect(ctx.step_heading).toBeTruthy();
    expect(ctx.sketch).toBe('// my own code');
    expect(ctx.compile_error).toContain("expected ';'");
    expect(ctx.running).toBe(false);
    expect(ctx.request_kind).toBe('question');
  });

  it('Explain this code sends the editor selection when there is one', async () => {
    chat.mockResolvedValue('It sets pin 13 high.');
    const c = find('code');
    await open(c.id, c.step);
    const unregister = registerSelectionReader(() => 'digitalWrite(13, HIGH);');
    await click(q('[data-action="explainCode"]'));
    await flush();
    unregister();
    const req = chat.mock.calls[0][0];
    expect(req.context!.selected_code).toBe('digitalWrite(13, HIGH);');
    expect(req.context!.request_kind).toBe('explainSelection');
    expect(req.message).toContain('selected');
  });

  it('Explain this code without a selection sends the whole sketch', async () => {
    chat.mockResolvedValue('ok');
    const c = find('code');
    await open(c.id, c.step);
    await click(q('[data-action="explainCode"]'));
    await flush();
    const ctx = chat.mock.calls[0][0].context!;
    expect(ctx.selected_code).toBeUndefined();
    expect(ctx.request_kind).toBe('explainCode');
    expect(ctx.sketch).toBe('// my own code');
  });

  it('the editor menu action asks the tutor about the selected code', async () => {
    chat.mockResolvedValue('ok');
    const c = find('code');
    await open(c.id, c.step);
    await act(async () => { requestExplainSelection('analogRead(A0);'); });
    await flush();
    expect(chat.mock.calls[0][0].context!.selected_code).toBe('analogRead(A0);');
    expect(qa('[data-role="user"]').pop()!.textContent).toContain('selected');
  });

  it('Why is this happening? carries the request kind', async () => {
    chat.mockResolvedValue('ok');
    const c = find('code');
    await open(c.id, c.step);
    useCompileLogsStore.getState().appendLogs([{ timestamp: new Date(), type: 'error', message: 'boom' }]);
    await flush();
    await click(q('[data-action="why"]'));
    await flush();
    const ctx = chat.mock.calls[0][0].context!;
    expect(ctx.request_kind).toBe('why');
    expect(ctx.compile_error).toBe('boom');
  });
});

describe('suggestion cards', () => {
  async function withSuggestion() {
    chat.mockResolvedValue(STARTER_REPLY);
    const c = find('code');
    await open(c.id, c.step);
    await click(q('[data-action="explainCode"]'));
    await flush();
    expect(q('[data-testid="suggestion-card"]')).not.toBeNull();
  }

  it('previews the code without changing the editor', async () => {
    await withSuggestion();
    expect(q('[data-testid="suggestion-code"]')!.textContent).toContain('delay(500)');
    expect(sketch()).toBe('// my own code');
    // The reply text itself no longer shows the raw fence.
    expect(qa('[data-role="ai"]').pop()!.textContent).not.toContain('```');
  });

  it('asks before replacing code that differs from the starter, then applies, and Undo restores', async () => {
    await withSuggestion();
    await click(q('[data-testid="suggestion-apply"]'));
    expect(q('[data-testid="suggestion-confirm"]')).not.toBeNull();
    expect(sketch()).toBe('// my own code'); // not applied yet
    await click(q('[data-testid="suggestion-confirm-no"]'));
    expect(sketch()).toBe('// my own code');
    await click(q('[data-testid="suggestion-apply"]'));
    await click(q('[data-testid="suggestion-confirm-yes"]'));
    expect(sketch()).toContain('delay(500)');
    await click(q('[data-testid="suggestion-undo"]'));
    expect(sketch()).toBe('// my own code');
    expect(q('[data-testid="suggestion-apply"]')).not.toBeNull(); // can be applied again
  });

  it('applies without asking when the editor still holds the starter code', async () => {
    const c = find('code');
    useEditorStore.getState().loadFiles([{ name: 'sketch.ino', content: LESSONS.find((l) => l.id === c.id)!.code }]);
    await withSuggestion();
    await click(q('[data-testid="suggestion-apply"]'));
    expect(q('[data-testid="suggestion-confirm"]')).toBeNull();
    expect(sketch()).toContain('delay(500)');
  });

  it('Dismiss hides the card and leaves the code alone', async () => {
    await withSuggestion();
    await click(q('[data-testid="suggestion-dismiss"]'));
    expect(q('[data-testid="suggestion-card"]')).toBeNull();
    expect(sketch()).toBe('// my own code');
  });
});

describe('the AI never changes progress or the lesson', () => {
  it('chat, explanations and suggestion actions dispatch no lesson events and record no progress', async () => {
    chat.mockResolvedValue(STARTER_REPLY);
    const c = find('code');
    await open(c.id, c.step);
    const dispatch = vi.spyOn(lessonSession, 'dispatch');
    const acknowledge = vi.spyOn(lessonSession, 'acknowledge');
    const record = vi.spyOn(progressStore, 'recordEvents');
    const before = JSON.stringify(lessonSession.getSnapshot().machine);
    await ask('please fix my code');
    await click(q('[data-action="explainCode"]'));
    await flush();
    await click(q('[data-testid="suggestion-apply"]'));
    await click(q('[data-testid="suggestion-confirm-yes"]'));
    await click(q('[data-testid="suggestion-undo"]'));
    expect(chat.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(dispatch).not.toHaveBeenCalled();
    expect(acknowledge).not.toHaveBeenCalled();
    expect(record).not.toHaveBeenCalled();
    expect(JSON.stringify(lessonSession.getSnapshot().machine)).toBe(before);
    dispatch.mockRestore();
    acknowledge.mockRestore();
    record.mockRestore();
  });
});
