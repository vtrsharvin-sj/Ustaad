// @vitest-environment jsdom
// Task 1.15: lesson initialization regression tests (bugs 1, 2, 8, 9 from task 1.14).
// Validates: Requirements 1.4, 2.2, 2.4, 25.1
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';

// The launcher pulls in Velxio's editor/simulator stores; replace it with a controllable load.
const loads: Array<{ id: string; resolve: (ok: boolean) => void }> = [];
vi.mock('../../ustaad/services/lessonLauncher', () => ({
  loadLessonIntoWorkspace: (lesson: { id: string }) =>
    new Promise<boolean>((resolve) => loads.push({ id: lesson.id, resolve })),
  openLessonPicker: () => {},
}));

import { progressStore } from '../../ustaad/services/progressStore';
import { createLessonSession, lessonSession, type SessionDeps } from '../../ustaad/services/lessonSession';
import { useLessonSession } from '../../ustaad/hooks/useLessonSession';
import { ErrorBoundary } from '../../ustaad/components/ErrorBoundary';
import { getLesson } from '../../ustaad/lessons';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Minimal stand-in for the tutor panel: welcome when no lesson, otherwise the lesson title. */
const Probe: React.FC = () => {
  const s = useLessonSession();
  if (!s.lesson) return <div className="ustaad-welcome">welcome</div>;
  return (
    <div>
      <span className="title">{s.lesson.id}</span>
      <span className="step">{s.step}</span>
    </div>
  );
};

let host: HTMLDivElement;
let root: Root;
beforeEach(async () => {
  await progressStore.init();
  await progressStore.recordEvents([{ k: 'lesson', key: 'l1' }]);
  loads.length = 0;
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const flush = () => act(async () => { await Promise.resolve(); });

describe('lesson session mount timing', () => {
  it('rejects a direct jump over an unfinished topic before loading its workspace', async () => {
    const before = lessonSession.getSnapshot();
    await lessonSession.start('l16', 2);
    expect(lessonSession.getSnapshot()).toBe(before);
    expect(loads).toHaveLength(0);
  });
  it('a panel mounted after start shows the lesson, not the welcome screen', async () => {
    const started = lessonSession.start('l1');
    await flush();
    act(() => root.render(<Probe />)); // mounts while the circuit is still loading
    expect(host.querySelector('.ustaad-welcome')).toBeNull();
    expect(host.querySelector('.title')?.textContent).toBe('l1');
    loads[0].resolve(true);
    await act(async () => { await started; });
    expect(host.querySelector('.title')?.textContent).toBe('l1');
  });

  it('two quick starts show only the second lesson', async () => {
    act(() => root.render(<Probe />));
    const first = lessonSession.start('l1');
    const second = lessonSession.start('l2');
    await flush();
    // The first start is superseded before it loads, so only the second reaches the loader.
    expect(loads.map((l) => l.id)).toEqual(['l2']);
    loads[0].resolve(true);
    await flush();
    expect(host.querySelector('.title')?.textContent).toBe('l2');
    await act(async () => { await Promise.all([first, second]); });
    expect(host.querySelector('.title')?.textContent).toBe('l2');
    expect(lessonSession.getSnapshot().status).toBe('ready');
  });
});

describe('abort on step and lesson change', () => {
  const makeDeps = (): SessionDeps => ({
    getLesson,
    loadWorkspace: async () => true,
    flushIfDirty: async () => {},
    readSaved: () => null,
    writeSaved: () => {},
  });

  it('goto aborts the signal handed out for the previous step and stops narration', async () => {
    const session = createLessonSession(makeDeps());
    const stop = vi.fn();
    session.onStopNarration(stop);
    await session.start('l1');
    const signal = session.getSignal();
    expect(signal.aborted).toBe(false);
    session.goto(1);
    expect(session.getSnapshot().step).toBe(0);
    expect(signal.aborted).toBe(false);
    session.acknowledge();
    session.goto(1);
    expect(signal.aborted).toBe(true);
    expect(session.getSignal().aborted).toBe(false);
    expect(stop).toHaveBeenCalled();
  });

  it('starting another lesson aborts the previous signal', async () => {
    const session = createLessonSession(makeDeps());
    await session.start('l1');
    const signal = session.getSignal();
    await session.start('l2');
    expect(signal.aborted).toBe(true);
  });
});

describe('ErrorBoundary', () => {
  it('renders an ErrorCard for a throwing child and Retry remounts it', () => {
    let shouldThrow = true;
    const Bomb: React.FC = () => {
      if (shouldThrow) throw new Error('boom');
      return <div className="ok">recovered</div>;
    };
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    act(() => root.render(<ErrorBoundary label="Tutor"><Bomb /></ErrorBoundary>));
    const alert = host.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('boom');
    shouldThrow = false;
    const retry = Array.from(host.querySelectorAll('button')).find((b) => b.textContent === 'Retry')!;
    act(() => retry.click());
    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(host.querySelector('.ok')?.textContent).toBe('recovered');
    spy.mockRestore();
  });
});
