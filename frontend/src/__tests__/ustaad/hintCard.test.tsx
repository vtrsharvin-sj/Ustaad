// @vitest-environment jsdom
// Task 9.12: HintCard flow: hint 1..3, highlight at hint 3, explicit solution confirm, assisted step.
// Validates: Requirements 15.1, 15.2, 15.3, 15.4, 15.5, 15.7
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';

vi.mock('../../ustaad/services/lessonLauncher', () => ({
  loadLessonIntoWorkspace: async () => true,
  openLessonPicker: () => {},
}));

import { HintCard } from '../../ustaad/components/Tutor/HintCard';
import { createHintSession } from '../../ustaad/services/hintSession';
import { createLessonSession, type SessionDeps } from '../../ustaad/services/lessonSession';
import { clearHintHighlight, getHintHighlight } from '../../ustaad/services/hintHighlight';
import { getLesson } from '../../ustaad/lessons';
import { getStepCircuit } from '../../ustaad/lessons/circuits';
import { setUstaadLanguage } from '../../ustaad/i18n/instance';
import type { ProgressEvent } from '../../ustaad/core/lessonMachine';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const deps: SessionDeps = {
  getLesson,
  loadWorkspace: async () => true,
  flushIfDirty: async () => {},
  readSaved: () => null,
  writeSaved: () => {},
};

const lesson = getLesson('l2')!;
const wireIdx = lesson.steps.findIndex((s) => s.type === 'wire');

let host: HTMLDivElement;
let root: Root;
beforeEach(async () => {
  await setUstaadLanguage('en-IN');
  clearHintHighlight();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const q = (id: string) => host.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const click = (el: HTMLElement | null) => act(async () => { el!.click(); });

describe('HintCard', () => {
  it('walks hint 1/3 to 3/3, then confirms the solution and marks the step assisted', async () => {
    const session = createLessonSession(deps);
    await session.start('l2', wireIdx);
    const hints = createHintSession({
      subscribe: session.subscribe,
      getSnapshot: session.getSnapshot,
      dispatch: session.dispatch,
      validate: () => undefined,
      hintLimit: () => 3,
    });
    const emitted: ProgressEvent[] = [];
    session.onProgress((e) => emitted.push(...e));
    const authored = getStepCircuit('l2', wireIdx)!;

    await act(async () => { root.render(<HintCard lesson={lesson} step={wireIdx} hints={hints} />); });
    expect(q('hint-button')?.textContent).toContain('(1/3)');
    expect(q('show-solution')).toBeNull();

    await click(q('hint-button'));
    expect(q('hint-1')?.textContent).toContain('1/3');
    expect(q('hint-1')?.textContent).toContain(authored.hints[0]);
    expect(q('hint-button')?.textContent).toContain('(2/3)');
    expect(getHintHighlight()).toBeNull();

    await click(q('hint-button'));
    expect(q('hint-2')?.textContent).toContain(authored.hints[1]);
    await click(q('hint-button'));
    expect(q('hint-3')?.textContent).toContain(authored.hints[2]);
    expect(q('hint-button')).toBeNull();
    expect(session.getSnapshot().machine.hintLevel[wireIdx]).toBe(3);
    // Hint 3 publishes the highlight for the overlay, in any difficulty.
    expect(getHintHighlight()?.target.kind).toBe('pins');

    // The solution needs a distinct, explicit confirmation.
    expect(q('hint-solution')).toBeNull();
    await click(q('show-solution'));
    expect(q('hint-confirm')).not.toBeNull();
    expect(q('hint-solution')).toBeNull();
    expect(session.getSnapshot().machine.solutionShown[wireIdx]).toBe(false);

    await click(q('cancel-solution'));
    expect(q('hint-confirm')).toBeNull();
    expect(q('show-solution')).not.toBeNull();

    await click(q('show-solution'));
    await click(q('confirm-solution'));
    expect(q('hint-solution')?.textContent).toContain(authored.solution.split('\n')[0]);
    expect(session.getSnapshot().machine.solutionShown[wireIdx]).toBe(true);

    // Meeting the objective afterwards completes the step as assisted (2 XP).
    session.dispatch({ t: 'circuitStatus', complete: true });
    expect(emitted).toContainEqual({ k: 'step', key: `l2#${wireIdx}`, assisted: true });
  });

  it('shows nothing on an explain step', async () => {
    const session = createLessonSession(deps);
    await session.start('l2', 0);
    const hints = createHintSession({
      subscribe: session.subscribe,
      getSnapshot: session.getSnapshot,
      dispatch: session.dispatch,
      validate: () => undefined,
      hintLimit: () => 3,
    });
    await act(async () => { root.render(<HintCard lesson={lesson} step={0} hints={hints} />); });
    expect(q('hint-card')).toBeNull();
  });

  it('starting another topic resets the hints', async () => {
    const session = createLessonSession(deps);
    await session.start('l2', wireIdx);
    const hints = createHintSession({
      subscribe: session.subscribe,
      getSnapshot: session.getSnapshot,
      dispatch: session.dispatch,
      validate: () => undefined,
      hintLimit: () => 3,
    });
    hints.request(lesson, wireIdx);
    expect(hints.get('l2', wireIdx).level).toBe(1);
    await session.start('l2', wireIdx);
    expect(hints.get('l2', wireIdx).level).toBe(0);
  });
});
