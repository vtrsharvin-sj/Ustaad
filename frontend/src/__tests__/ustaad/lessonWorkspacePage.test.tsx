// @vitest-environment jsdom
// Task 7.7: Reset topic confirmation, start-step resolution, and session-level reset.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { ResetTopicDialog, resolveStartStep } from '../../ustaad/pages/LessonWorkspace';
import { UstaadI18nProvider } from '../../ustaad/i18n/UstaadI18nProvider';
import { setUstaadLanguage } from '../../ustaad/i18n/instance';
import { createLessonSession, type SessionDeps } from '../../ustaad/services/lessonSession';
import { getLesson } from '../../ustaad/lessons';
import { updatePrefs } from '../../ustaad/services/storage/prefs';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(async () => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  localStorage.clear();
  await setUstaadLanguage('en-IN');
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const renderDialog = async (props: { open: boolean; busy?: boolean; onCancel: () => void; onConfirm: () => void }) => {
  await act(async () => {
    root.render(
      <UstaadI18nProvider>
        <ResetTopicDialog open={props.open} busy={props.busy ?? false} onCancel={props.onCancel} onConfirm={props.onConfirm} />
      </UstaadI18nProvider>,
    );
  });
};

describe('Reset topic confirmation', () => {
  it('renders nothing while closed', async () => {
    await renderDialog({ open: false, onCancel: vi.fn(), onConfirm: vi.fn() });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('asks first, and does not reset until confirmed', async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    await renderDialog({ open: true, onCancel, onConfirm });
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain('Reset this topic?');
    expect(dialog.textContent).toContain('starting circuit and code');
    expect(onConfirm).not.toHaveBeenCalled();
    await act(async () => {
      (document.querySelector('[data-testid="reset-topic-confirm"]') as HTMLButtonElement).click();
    });
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('Cancel and Escape leave the workspace alone', async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    await renderDialog({ open: true, onCancel, onConfirm });
    const cancel = [...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent === 'Cancel') as HTMLButtonElement;
    await act(async () => cancel.click());
    expect(onCancel).toHaveBeenCalledTimes(1);
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(onCancel.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(onConfirm).not.toHaveBeenCalled();
  });
});

describe('resolveStartStep', () => {
  const lesson = getLesson('l4')!;
  it('uses ?step= when it is valid, clamped to the last step', () => {
    expect(resolveStartStep(lesson, '2')).toBe(2);
    expect(resolveStartStep(lesson, '99')).toBe(lesson.steps.length - 1);
  });
  it('resumes the saved step of the same topic when there is no ?step=', () => {
    updatePrefs({ lastLesson: { id: 'l4', step: 1 } });
    expect(resolveStartStep(lesson, null)).toBe(1);
  });
  it('starts at the first step for a topic that was not the last one open', () => {
    updatePrefs({ lastLesson: { id: 'l9', step: 3 } });
    expect(resolveStartStep(lesson, null)).toBe(0);
    expect(resolveStartStep(lesson, 'abc')).toBe(0);
    expect(resolveStartStep(lesson, '-1')).toBe(0);
  });
});

describe('session resetWorkspace', () => {
  const makeDeps = (reset: SessionDeps['resetWorkspace']): SessionDeps => ({
    getLesson,
    loadWorkspace: async () => true,
    resetWorkspace: reset,
    flushIfDirty: async () => {},
    readSaved: () => null,
    writeSaved: () => {},
  });

  it('reloads the starter without moving the step or clearing finished steps', async () => {
    const reset = vi.fn(async () => true);
    const session = createLessonSession(makeDeps(reset));
    await session.start('l1');
    session.dispatch({ t: 'goto', step: 0 });
    session.goto(1);
    const before = session.getSnapshot();
    expect(await session.resetWorkspace()).toBe(true);
    expect(reset).toHaveBeenCalledWith(expect.objectContaining({ id: 'l1' }));
    const after = session.getSnapshot();
    expect(after.step).toBe(before.step);
    expect(after.machine.done).toEqual(before.machine.done);
    expect(after.status).toBe('ready');
  });

  it('does nothing before a topic is open', async () => {
    const reset = vi.fn(async () => true);
    const session = createLessonSession(makeDeps(reset));
    expect(await session.resetWorkspace()).toBe(false);
    expect(reset).not.toHaveBeenCalled();
  });

  it('reports a failed reset', async () => {
    const session = createLessonSession(makeDeps(async () => false));
    await session.start('l1');
    expect(await session.resetWorkspace()).toBe(false);
    expect(session.getSnapshot().loadError).toBeTruthy();
  });
});
