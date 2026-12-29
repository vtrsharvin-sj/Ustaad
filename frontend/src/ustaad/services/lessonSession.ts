// Lesson session controller: owns the active lesson and step outside React so a panel that
// mounts late (or remounts after an error) always finds the right lesson. It drives the pure
// reducer in core/lessonMachine.ts and does the side effects the reducer must not do:
//   persist lastLesson (synchronously, before anything loads), abort in-flight AI requests,
//   stop narration, flush unsaved personal work, load the circuit, ignore stale loads.
import {
  reduce,
  canNavigateTo,
  initialLessonState,
  type LessonEvent,
  type LessonState,
  type WireMode,
  type ProgressEvent as MachineProgressEvent,
} from '../core/lessonMachine';
import type { LessonV2 } from '../core/types';
import { getLesson, LESSONS } from '../lessons';
import { lessonState } from '../core/progression';
import { isTeacherMode } from './teacherMode';
import { getStepCircuit } from '../lessons/circuits';
import { loadPrefs, updatePrefs } from './storage/prefs';
import { topicWorkspace } from './topicWorkspace';
import { progressStore } from './progressStore';

/** Kept for compatibility with the pre-session panel (per-tab resume). */
export const CURRENT_LESSON_KEY = 'ustaad-current-lesson';

export interface SessionSnapshot {
  lesson: LessonV2 | null;
  /** Step index; equals lesson.steps.length once the learner has finished the lesson. */
  step: number;
  finished: boolean;
  status: 'idle' | 'loading' | 'ready';
  machine: LessonState;
  /** Increments on every start/goto/restore; effects key on it. */
  seq: number;
  /** Increments only when a new lesson is started. */
  startId: number;
  /** 'user' for start/goto (narration may auto-play), 'restore' after a reload (it must not). */
  origin: 'user' | 'restore';
  loadError: string | null;
}

export interface SessionDeps {
  canStart?(lesson: LessonV2): boolean;
  getLesson(id: string): LessonV2 | undefined;
  /** Put the topic on the canvas. isStale turns true once a newer start has taken over. */
  loadWorkspace(lesson: LessonV2, isStale?: () => boolean): Promise<boolean>;
  /** Replace the canvas with the topic's starter circuit and code, forgetting the saved workspace. */
  resetWorkspace?(lesson: LessonV2): Promise<boolean>;
  /** Save unsaved personal-project edits before the canvas is replaced. */
  flushIfDirty(): Promise<void>;
  /** Steps and completion already earned in saved progress, so reopening or reloading never re-earns or loses them. Optional (tests). */
  readProgress?(lessonId: string, stepCount: number): Promise<{ done: boolean[]; assisted: boolean[]; review: boolean }>;
  readSaved(): { id: string; step: number } | null;
  writeSaved(v: { id: string; step: number }): void;
}

type Flusher = () => Promise<void>;
let projectFlusher: Flusher | null = null;
/**
 * Personal projects do not exist yet (My Projects arrives in Phase 7), so nothing is
 * registered today and flushIfDirty is a no-op. The projects workspace will register its
 * autosave flush here so starting a lesson can never discard unsaved project edits.
 */
export function registerProjectFlusher(fn: Flusher | null): void {
  projectFlusher = fn;
}

export const realDeps: SessionDeps = {
  canStart(lesson) {
    const { loading, error, doc } = progressStore.getSnapshot();
    return !loading && !error && lessonState(lesson, doc, LESSONS, null, { teacherMode: isTeacherMode() }) !== 'locked';
  },
  getLesson,
  loadWorkspace: (lesson, isStale) => topicWorkspace.load(lesson, isStale),
  resetWorkspace: (lesson) => topicWorkspace.reset(lesson),
  flushIfDirty: async () => {
    if (projectFlusher) await projectFlusher();
    await topicWorkspace.flush();
  },
  async readProgress(lessonId, stepCount) {
    await progressStore.init();
    const events = progressStore.getSnapshot().doc.events;
    const done = new Array<boolean>(stepCount).fill(false);
    const assisted = new Array<boolean>(stepCount).fill(false);
    let review = false;
    for (const e of events) {
      if (e.k === 'lesson' && e.key === lessonId) review = true;
      if (e.k === 'step' && e.key.startsWith(lessonId + '#')) {
        const i = Number(e.key.slice(lessonId.length + 1));
        if (Number.isInteger(i) && i >= 0 && i < stepCount) {
          done[i] = true;
          assisted[i] = e.assisted === true;
        }
      }
    }
    return { done, assisted, review };
  },
  readSaved() {
    const p = loadPrefs().lastLesson;
    if (p) return p;
    try {
      const raw = JSON.parse(sessionStorage.getItem(CURRENT_LESSON_KEY) || 'null') as { id?: unknown; step?: unknown } | null;
      if (raw && typeof raw.id === 'string' && typeof raw.step === 'number' && raw.step >= 0) {
        return { id: raw.id, step: Math.floor(raw.step) };
      }
    } catch {
      /* nothing saved */
    }
    return null;
  },
  writeSaved(v) {
    updatePrefs({ lastLesson: v }); // synchronous localStorage write
    try {
      sessionStorage.setItem(CURRENT_LESSON_KEY, JSON.stringify(v));
    } catch {
      /* private mode */
    }
  },
};

/** Per step: 'build' or 'inspect' for wire steps that have a circuit, otherwise null. */
export function wireModesFor(lesson: LessonV2): WireMode[] {
  return lesson.steps.map((s, i) => (s.type === 'wire' ? getStepCircuit(lesson.id, i)?.mode ?? null : null));
}
export function createLessonSession(deps: SessionDeps) {
  let machine: LessonState = initialLessonState;
  let finished = false;
  let requestCounter = 0;
  let seq = 0;
  let startId = 0;
  let origin: 'user' | 'restore' = 'restore';
  let loadError: string | null = null;
  let progressReady = true;
  let controller = new AbortController();
  let snap: SessionSnapshot = build();
  const listeners = new Set<() => void>();
  const stoppers = new Set<() => void>();
  const progressListeners = new Set<(events: MachineProgressEvent[]) => void>();

  /** Run the reducer and forward any progress events it emits to the progress listeners. */
  function run(event: LessonEvent): void {
    const r = reduce(machine, event);
    machine = r.state;
    if (r.emitted.length) progressListeners.forEach((l) => l(r.emitted));
  }

  /** Silently apply already-earned progress. Ignored if a newer start took over meanwhile. */
  async function hydrate(lesson: LessonV2, requestId: number): Promise<void> {
    if (!deps.readProgress) return;
    try {
      const p = await deps.readProgress(lesson.id, lesson.steps.length);
      if (requestId !== requestCounter) return;
      run({ t: 'hydrate', lessonId: lesson.id, ...p });
      const firstIncomplete = machine.done.findIndex(d => !d);
      if (firstIncomplete >= 0 && machine.step > firstIncomplete) {
        run({ t: 'goto', step: firstIncomplete });
        finished = false;
        deps.writeSaved({ id: lesson.id, step: firstIncomplete });
      }
      publish();
    } catch {
      /* progress unreadable: the learner simply starts with nothing marked done */
    } finally {
      if (requestId === requestCounter) progressReady = true;
    }
  }

  function lessonNow(): LessonV2 | null {
    return machine.activeLessonId ? deps.getLesson(machine.activeLessonId) ?? null : null;
  }
  function build(): SessionSnapshot {
    const lesson = lessonNow();
    return {
      lesson,
      step: finished && lesson ? lesson.steps.length : machine.step,
      finished,
      status: machine.status,
      machine,
      seq,
      startId,
      origin,
      loadError,
    };
  }
  function publish(): void {
    snap = build();
    listeners.forEach((l) => l());
  }
  function interrupt(): void {
    controller.abort();
    controller = new AbortController();
    stoppers.forEach((s) => s());
  }

  /** Start a lesson. Resolves when its circuit is loaded (or the start was superseded). */
  async function start(lessonId: string, step = 0): Promise<void> {
    const lesson = deps.getLesson(lessonId);
    if (!lesson || deps.canStart?.(lesson) === false) return;
    const requestId = ++requestCounter;
    progressReady = !deps.readProgress;
    interrupt();
    // Persist first: if the load is slow or the page reloads, the next load resumes this lesson.
    deps.writeSaved({ id: lesson.id, step });
    machine = reduce(machine, {
      t: 'start',
      lessonId: lesson.id,
      requestId,
      stepTypes: lesson.steps.map((s) => s.type),
      wireModes: wireModesFor(lesson),
      step: deps.readProgress ? 0 : step,
    }).state;
    finished = false;
    origin = 'user';
    loadError = null;
    seq++;
    startId++;
    publish();
    // A lesson being picked brings the panel back, even if it was hidden or not yet mounted.
    window.dispatchEvent(new CustomEvent('ustaad:lesson-loaded', { detail: lesson }));
    try {
      await deps.flushIfDirty();
      if (requestId !== requestCounter) return;
      const ok = await deps.loadWorkspace(lesson, () => requestId !== requestCounter);
      if (requestId !== requestCounter) return; // a newer start owns the canvas now
      if (!ok) throw new Error('The workspace was replaced while the topic was loading.');
      run({ t: 'loaded', requestId });
      publish();
      await hydrate(lesson, requestId);
      if (deps.readProgress && requestId === requestCounter && step > 0) {
        const firstIncomplete = machine.done.findIndex(d => !d);
        const target = Math.min(step, firstIncomplete < 0 ? lesson.steps.length - 1 : firstIncomplete);
        run({ t: 'goto', step: target });
        deps.writeSaved({ id: lesson.id, step: machine.step });
        publish();
      }
    } catch (e) {
      if (requestId !== requestCounter) return;
      loadError = e instanceof Error ? e.message : 'The topic could not be loaded.';
      publish();
    }
  }

  /** Move to a step; `index === steps.length` marks the lesson finished. */
  function goto(index: number): void {
    const lesson = lessonNow();
    if (!lesson || !Number.isInteger(index) || index < 0 || index > lesson.steps.length) return;
    if (!progressReady || machine.status !== 'ready' || (index > machine.step && !canNavigateTo(machine, index))) return;
    interrupt();
    if (index >= lesson.steps.length) {
      finished = true;
    } else {
      finished = false;
      run({ t: 'goto', step: index });
    }
    origin = 'user';
    seq++;
    deps.writeSaved({ id: lesson.id, step: index });
    publish();
  }

  /**
   * Put the open topic's starter circuit and code back and forget its saved workspace.
   * Step progress and the reducer state are untouched. Does nothing while a topic is still loading.
   */
  async function resetWorkspace(): Promise<boolean> {
    const lesson = lessonNow();
    if (!lesson || machine.status !== 'ready' || !deps.resetWorkspace) return false;
    interrupt();
    loadError = null;
    try {
      const ok = await deps.resetWorkspace(lesson);
      if (!ok) throw new Error('The workspace was replaced while the topic was resetting.');
      return true;
    } catch (e) {
      loadError = e instanceof Error ? e.message : 'The topic could not be reset.';
      publish();
      return false;
    }
  }

  /** Resume the saved lesson and step after a reload. The canvas is not touched. */
  function restore(): void {
    if (machine.activeLessonId) return;
    const saved = deps.readSaved();
    const lesson = saved && deps.getLesson(saved.id);
    if (!saved || !lesson || deps.canStart?.(lesson) === false) return;
    const requestId = ++requestCounter;
    progressReady = !deps.readProgress;
    const n = lesson.steps.length;
    machine = reduce(machine, {
      t: 'start',
      lessonId: lesson.id,
      requestId,
      stepTypes: lesson.steps.map((s) => s.type),
      wireModes: wireModesFor(lesson),
      step: deps.readProgress ? 0 : Math.min(saved.step, Math.max(n - 1, 0)),
    }).state;
    machine = reduce(machine, { t: 'loaded', requestId }).state;
    finished = !deps.readProgress && saved.step >= n;
    origin = 'restore';
    seq++;
    startId++;
    publish();
    void hydrate(lesson, requestId).then(() => {
      if (!deps.readProgress || requestId !== requestCounter) return;
      const firstIncomplete = machine.done.findIndex(d => !d);
      const target = Math.min(saved.step, firstIncomplete < 0 ? n : firstIncomplete);
      finished = target >= n && n > 0;
      if (!finished) run({ t: 'goto', step: Math.min(target, Math.max(n - 1, 0)) });
      deps.writeSaved({ id: lesson.id, step: finished ? n : machine.step });
      publish();
    });
  }

  return {
    start,
    goto,
    restore,
    resetWorkspace,
    getSnapshot: () => snap,
    subscribe(l: () => void) {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    /** Signal aborted on the next step or lesson change. Grab it when you issue a request. */
    getSignal: () => controller.signal,
    /** Register a callback that stops audio; called on every start and goto. */
    onStopNarration(cb: () => void) {
      stoppers.add(cb);
      return () => {
        stoppers.delete(cb);
      };
    },
    /** Tell the session the learner changed language/left: abort and stop without moving. */
    interrupt,
    /**
     * Feed an objective event (circuitStatus, compiled, runStarted, quizGraded, ...) to the
     * reducer. Progress events it emits go to onProgress listeners; the snapshot is republished.
     */
    dispatch(event: LessonEvent): void {
      run(event);
      publish();
    },
    /** The learner explicitly confirmed they understood the current explain step. */
    acknowledge(): void {
      run({ t: 'acknowledge' });
      publish();
    },
    /** Subscribe to progress events (step, quiz, lesson) emitted by the reducer. */
    onProgress(cb: (events: MachineProgressEvent[]) => void) {
      progressListeners.add(cb);
      return () => {
        progressListeners.delete(cb);
      };
    },
  };
}

export const lessonSession = createLessonSession(realDeps);
if (realDeps.readSaved()) void progressStore.init().then(() => lessonSession.restore());
// Dev-only handle so browser tests can feed objective events (wire/compile/run sources arrive in Phase 4).
if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as { __ustaadSession?: typeof lessonSession }).__ustaadSession = lessonSession;
}
// Real progress: events the reducer emits (a step objective met, quiz correct, lesson done) are recorded.
lessonSession.onProgress((events) => {
  void progressStore.recordEvents(events);
});

/** Start a lesson through the shared session (used by the picker and the panel). */
export function startLesson(lesson: LessonV2, step = 0): Promise<void> {
  return lessonSession.start(lesson.id, step);
}
