// Circuit-complete celebration (task 9.15, requirements 13.8, 4.6).
//
// A celebration starts only from a real transition: the lesson reducer emitted a new `step` event
// for the open build-mode wire step (its circuit just became correct). Restoring, reopening a
// finished topic and previewing never emit that event, so they never celebrate.
//
//   celebrating  card + spark burst; the Run button is highlighted until the simulation starts
//   running      the simulation started; Ustaad watches for a lit LED
//   lit          an LED really lit up (brightness read from the simulated part)
//
// The service is a factory over small dependency interfaces so it can be tested without a browser.
import type { ProgressEvent } from '../core/lessonMachine';
import { getStepCircuit } from '../lessons/circuits';
import { getCircuitExplain } from '../lessons/circuitExplain';
import type { LessonV2 } from '../core/types';

export type CelebrationStage = 'celebrating' | 'running' | 'lit';

export interface Celebration {
  /** Increases for every celebration, so the burst animation replays only for a new one. */
  id: number;
  lessonId: string;
  step: number;
  stage: CelebrationStage;
  /** XP the completion actually earned. 0 until known, and 0 when nothing was awarded. */
  xp: number;
  why: string | null;
  expected: string | null;
}

export interface CelebrationSession {
  getSnapshot(): { lesson: LessonV2 | null; step: number; seq: number; status: string };
  subscribe(cb: () => void): () => void;
  onProgress(cb: (events: ProgressEvent[]) => void): () => void;
}

export interface CelebrationDeps {
  session: CelebrationSession;
  /** Calls cb with the XP of each real award. */
  onAward(cb: (xp: number) => void): () => void;
  /** Resolves once the awards of already-recorded events have been reported. */
  settled(): Promise<void>;
  /** The simulation is running right now. */
  isRunning(): boolean;
  /** Calls cb when the simulation starts. */
  subscribeRunStarted(cb: () => void): () => void;
  /** True when an LED in the circuit is lit now; null when this cannot be read. */
  readLedLit(): boolean | null;
  runSimulation(): void;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(h: unknown): void;
}

export const LED_WATCH_MS = 5000;
export const LED_POLL_MS = 250;

export function createCircuitCelebration(deps: CelebrationDeps) {
  let current: Celebration | null = null;
  let counter = 0;
  let stops: Array<() => void> = [];
  let pollTimer: unknown = null;
  let pollStarted = 0;
  const listeners = new Set<() => void>();

  const publish = (next: Celebration | null) => {
    current = next;
    listeners.forEach((l) => l());
  };
  const patch = (id: number, p: Partial<Celebration>) => {
    if (current && current.id === id) publish({ ...current, ...p });
  };

  function stopPolling() {
    if (pollTimer !== null) deps.clearTimer(pollTimer);
    pollTimer = null;
  }
  function watchLed(id: number) {
    stopPolling();
    pollStarted = 0;
    const tick = () => {
      pollTimer = null;
      if (!current || current.id !== id || current.stage === 'lit') return;
      if (deps.readLedLit() === true) return void patch(id, { stage: 'lit' });
      pollStarted += LED_POLL_MS;
      if (pollStarted < LED_WATCH_MS) pollTimer = deps.setTimer(tick, LED_POLL_MS);
    };
    tick();
  }
  function onRunStarted() {
    if (!current || current.stage !== 'celebrating') return;
    patch(current.id, { stage: 'running' });
    watchLed(current.id);
  }

  function begin(lesson: LessonV2, step: number) {
    const id = ++counter;
    const text = getCircuitExplain(lesson.id, step);
    stopPolling();
    publish({
      id,
      lessonId: lesson.id,
      step,
      stage: 'celebrating',
      xp: 0,
      why: text?.why ?? null,
      expected: text?.expected ?? null,
    });
    // XP: the recording is asynchronous; collect the awards reported until it has settled.
    let earned = 0;
    const off = deps.onAward((xp) => {
      earned += xp;
    });
    void deps.settled().then(() => {
      off();
      patch(id, { xp: earned });
    });
    if (deps.isRunning()) onRunStarted();
  }

  function onProgress(events: ProgressEvent[]) {
    const snap = deps.session.getSnapshot();
    const lesson = snap.lesson;
    if (!lesson || snap.status !== 'ready') return;
    const key = `${lesson.id}#${snap.step}`;
    if (!events.some((e) => e.k === 'step' && e.key === key)) return;
    if (lesson.steps[snap.step]?.type !== 'wire') return;
    // Pre-wired ('inspect') steps are acknowledged, not built, so there is no circuit to celebrate.
    if (getStepCircuit(lesson.id, snap.step)?.mode !== 'build') return;
    begin(lesson, snap.step);
  }

  /** Leaving the step (or the topic) ends the celebration. */
  function onSessionChange() {
    if (!current) return;
    const snap = deps.session.getSnapshot();
    if (snap.lesson?.id !== current.lessonId || snap.step !== current.step) dismiss();
  }

  function dismiss() {
    stopPolling();
    if (current) publish(null);
  }

  return {
    start() {
      if (stops.length) return;
      stops = [
        deps.session.onProgress(onProgress),
        deps.session.subscribe(onSessionChange),
        deps.subscribeRunStarted(onRunStarted),
      ];
    },
    stop() {
      stops.forEach((s) => s());
      stops = [];
      stopPolling();
    },
    getSnapshot: (): Celebration | null => current,
    subscribe(l: () => void) {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    /** Press Run for the learner. The stage moves on when the simulation really starts. */
    run: () => deps.runSimulation(),
    dismiss,
    /** True while Run is the next action. */
    highlightRun: (): boolean => current?.stage === 'celebrating',
  };
}
