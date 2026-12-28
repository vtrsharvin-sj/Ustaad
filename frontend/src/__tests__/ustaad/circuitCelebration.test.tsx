// @vitest-environment jsdom
// Task 9.15: circuit-complete celebration.
// Validates: Requirements 13.8, 4.6
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import '../../ustaad/i18n/instance';
import { createLessonSession, type SessionDeps } from '../../ustaad/services/lessonSession';
import { createCircuitCelebration, LED_WATCH_MS, type CelebrationDeps } from '../../ustaad/services/circuitCelebration';
import { CircuitCompleteView, BURST_MS } from '../../ustaad/components/Celebration/CircuitCompleteView';
import { getLesson } from '../../ustaad/lessons';
import { circuitExplainKeys, getCircuitExplain } from '../../ustaad/lessons/circuitExplain';
import { circuitLessonIds, getStepCircuit } from '../../ustaad/lessons/circuits';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Rig {
  session: ReturnType<typeof createLessonSession>;
  svc: ReturnType<typeof createCircuitCelebration>;
  setAward: (xp: number) => void;
  setRunning: (v: boolean) => void;
  startRun: () => void;
  setLed: (v: boolean | null) => void;
  runs: { n: number };
}

function rig(progress?: { done: boolean[]; review: boolean }): Rig {
  const deps: SessionDeps = {
    getLesson,
    loadWorkspace: async () => true,
    flushIfDirty: async () => {},
    readProgress: progress
      ? async (_id, n) => ({ done: progress.done.concat(new Array(n).fill(false)).slice(0, n), assisted: new Array(n).fill(false), review: progress.review })
      : undefined,
    readSaved: () => null,
    writeSaved: () => {},
  };
  const session = createLessonSession(deps);
  let award = 0;
  let running = false;
  let led: boolean | null = false;
  const awardCbs = new Set<(xp: number) => void>();
  const runCbs = new Set<() => void>();
  const runs = { n: 0 };
  const cd: CelebrationDeps = {
    session,
    onAward: (cb) => (awardCbs.add(cb), () => awardCbs.delete(cb)),
    settled: async () => {
      if (award > 0) awardCbs.forEach((c) => c(award));
    },
    isRunning: () => running,
    subscribeRunStarted: (cb) => (runCbs.add(cb), () => runCbs.delete(cb)),
    readLedLit: () => led,
    runSimulation: () => void runs.n++,
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
  };
  const svc = createCircuitCelebration(cd);
  svc.start();
  return {
    session,
    svc,
    runs,
    setAward: (xp) => (award = xp),
    setRunning: (v) => (running = v),
    startRun: () => {
      running = true;
      runCbs.forEach((c) => c());
    },
    setLed: (v) => (led = v),
  };
}

const settle = () => new Promise<void>((r) => setTimeout(r, 0));

async function openL2(r: Rig) {
  await r.session.start('l2', 1);
  await settle();
}

describe('celebration service', () => {
  it('starts on the new completion of a build wire step, with why and expected text', async () => {
    const r = rig();
    r.setAward(5);
    await openL2(r);
    expect(r.svc.getSnapshot()).toBeNull();
    r.session.dispatch({ t: 'circuitStatus', complete: true });
    await settle();
    const c = r.svc.getSnapshot();
    expect(c?.stage).toBe('celebrating');
    expect(c?.lessonId).toBe('l2');
    expect(c?.why).toMatch(/closed loop/);
    expect(c?.expected).toMatch(/Run/);
    expect(c?.xp).toBe(5);
    expect(r.svc.highlightRun()).toBe(true);
    // The same completion repeated is not a new transition.
    const id = c!.id;
    r.session.dispatch({ t: 'circuitStatus', complete: true });
    await settle();
    expect(r.svc.getSnapshot()?.id).toBe(id);
  });

  it('reports 0 XP when nothing was awarded', async () => {
    const r = rig();
    r.setAward(0);
    await openL2(r);
    r.session.dispatch({ t: 'circuitStatus', complete: true });
    await settle();
    expect(r.svc.getSnapshot()?.xp).toBe(0);
  });

  it('does not start when the step was already earned (restore or review)', async () => {
    const earned = rig({ done: [false, true], review: false });
    await openL2(earned);
    earned.session.dispatch({ t: 'circuitStatus', complete: true });
    await settle();
    expect(earned.svc.getSnapshot()).toBeNull();

    const review = rig({ done: [], review: true });
    await openL2(review);
    review.session.dispatch({ t: 'circuitStatus', complete: true });
    await settle();
    expect(review.svc.getSnapshot()).toBeNull();
  });

  it('does not start for a pre-wired (inspect) step or an explain step', async () => {
    const r = rig();
    await r.session.start('l1', 2);
    await settle();
    r.session.acknowledge();
    await settle();
    expect(r.svc.getSnapshot()).toBeNull();
  });

  it('ends when the learner leaves the step', async () => {
    const r = rig();
    await openL2(r);
    r.session.dispatch({ t: 'circuitStatus', complete: true });
    await settle();
    expect(r.svc.getSnapshot()).not.toBeNull();
    r.session.goto(0);
    expect(r.svc.getSnapshot()).toBeNull();
  });

  describe('after Run', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    async function complete(r: Rig) {
      await r.session.start('l2', 1);
      await vi.advanceTimersByTimeAsync(5);
      r.session.dispatch({ t: 'circuitStatus', complete: true });
      await vi.advanceTimersByTimeAsync(5);
    }

    it('Run asks the editor to run, then a lit LED is confirmed from real LED state', async () => {
      const r = rig();
      await complete(r);
      r.svc.run();
      expect(r.runs.n).toBe(1);
      expect(r.svc.getSnapshot()?.stage).toBe('celebrating'); // not yet: nothing is running
      r.startRun();
      expect(r.svc.getSnapshot()?.stage).toBe('running');
      expect(r.svc.highlightRun()).toBe(false);
      r.setLed(true);
      await vi.advanceTimersByTimeAsync(300);
      expect(r.svc.getSnapshot()?.stage).toBe('lit');
    });

    it('never claims a lit LED when none is detected', async () => {
      const r = rig();
      await complete(r);
      r.setLed(null);
      r.startRun();
      await vi.advanceTimersByTimeAsync(LED_WATCH_MS + 1000);
      expect(r.svc.getSnapshot()?.stage).toBe('running');
    });
  });
});

describe('circuit explanations', () => {
  it('cover exactly the wire steps that have a circuit', () => {
    const fromCircuits = circuitLessonIds()
      .flatMap((id) => {
        const lesson = getLesson(id)!;
        return lesson.steps.flatMap((s, i) => (s.type === 'wire' && getStepCircuit(id, i) ? [`${id}/${i}`] : []));
      })
      .sort();
    expect(circuitExplainKeys().sort()).toEqual(fromCircuits);
    for (const k of fromCircuits) {
      const [id, step] = k.split('/');
      const e = getCircuitExplain(id, Number(step));
      expect(e?.why.length).toBeGreaterThan(20);
      expect(e?.expected.length).toBeGreaterThan(10);
    }
  });
});

describe('CircuitCompleteView', () => {
  let host: HTMLDivElement;
  let root: Root;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });
  const base = { id: 1, lessonId: 'l2', step: 1, stage: 'celebrating' as const, xp: 5, why: 'W text', expected: 'E text' };
  const render = (over: Partial<React.ComponentProps<typeof CircuitCompleteView>>) =>
    act(() =>
      root.render(
        <CircuitCompleteView
          celebration={base}
          lessonId="l2"
          step={1}
          reducedMotion={false}
          anchor={() => ({ x: 100, y: 100 })}
          onRun={() => {}}
          onDismiss={() => {}}
          {...over}
        />,
      ),
    );

  it('shows the title, why, expected, XP and a Run action, with a spark burst that ends', () => {
    vi.useFakeTimers();
    const onRun = vi.fn();
    render({ onRun });
    expect(host.textContent).toContain('Circuit complete');
    expect(host.textContent).toContain('W text');
    expect(host.textContent).toContain('E text');
    expect(host.querySelector('[data-testid="celebration-xp"]')?.textContent).toBe('+5 XP');
    expect(document.querySelector('[data-testid="spark-burst"]')).not.toBeNull();
    act(() => void vi.advanceTimersByTime(BURST_MS + 10));
    expect(document.querySelector('[data-testid="spark-burst"]')).toBeNull();
    act(() => host.querySelector<HTMLButtonElement>('[data-testid="celebration-run"]')!.click());
    expect(onRun).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('shows no XP chip when nothing was awarded', () => {
    render({ celebration: { ...base, xp: 0 } });
    expect(host.querySelector('[data-testid="celebration-xp"]')).toBeNull();
  });

  it('reduced motion: no burst, a static check mark stays', () => {
    render({ reducedMotion: true });
    expect(document.querySelector('[data-testid="spark-burst"]')).toBeNull();
    expect(host.querySelector('[data-testid="celebration-check"]')).not.toBeNull();
  });

  it('shows nothing for another step, and a status line after Run', () => {
    render({ step: 2 });
    expect(host.querySelector('[data-testid="circuit-complete"]')).toBeNull();
    render({ celebration: { ...base, stage: 'lit' } });
    expect(host.querySelector('[data-testid="celebration-status"]')?.textContent).toContain('The LED is lit');
    expect(host.querySelector('[data-testid="celebration-run"]')).toBeNull();
    render({ celebration: { ...base, stage: 'running' } });
    expect(host.querySelector('[data-testid="celebration-status"]')?.textContent).toBe('Simulation running');
  });
});
