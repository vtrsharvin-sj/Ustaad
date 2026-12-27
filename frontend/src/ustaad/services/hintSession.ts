// Per-step hint state for the running session (task 9.12). In memory only: it resets when a
// topic starts and is never written to storage. Hint requests and the solution reveal are
// forwarded to the lesson reducer (`hintRequested`, `solutionRevealed`), which marks the step
// Assisted so completing it later awards 2 XP instead of 5.

import {
  buildHintContent,
  canRevealSolution,
  highlightFor,
  hintKey,
  initialHintState,
  request,
  revealSolution,
  type HintState,
  type RevealResult,
} from '../core/hintMachine';
import { validateCircuit, type ValidationResult } from '../core/circuitValidator';
import type { LessonEvent } from '../core/lessonMachine';
import type { LessonV2 } from '../core/types';
import { getStepCircuit } from '../lessons/circuits';
import { netsFromSimulator } from './netAdapter';
import { clearHintHighlight, getHintHighlight, setHintHighlight } from './hintHighlight';
import { lessonSession, type SessionSnapshot } from './lessonSession';
import { guidanceOf } from './wiringGuidance';

export interface HintSessionDeps {
  subscribe(cb: () => void): () => void;
  getSnapshot(): SessionSnapshot;
  dispatch(event: LessonEvent): void;
  /** Validator result for the live circuit of this step, or undefined when unavailable. */
  validate(lesson: LessonV2, step: number): ValidationResult | undefined;
  /** Most hints the current Wiring_Difficulty allows on this step (0..3). */
  hintLimit(lesson: LessonV2, step: number): number;
}

export function liveValidation(lesson: LessonV2, step: number): ValidationResult | undefined {
  const spec = getStepCircuit(lesson.id, step)?.spec ?? lesson.steps[step]?.circuit;
  if (!spec) return undefined;
  try {
    return validateCircuit(netsFromSimulator(), spec);
  } catch {
    return undefined;
  }
}

/** Wire steps follow the Wiring_Difficulty (Challenge allows none until the circuit is checked); other steps allow all 3. */
export function wiringHintLimit(lesson: LessonV2, step: number): number {
  if (lesson.steps[step]?.type !== 'wire') return 3;
  return Math.min(3, guidanceOf(lesson.id, step).hintsAllowed);
}

export function createHintSession(deps: HintSessionDeps) {
  const states = new Map<string, HintState>();
  const listeners = new Set<() => void>();
  let lastStartId = deps.getSnapshot().startId;
  let snapshot = new Map<string, HintState>();
  const publish = () => {
    snapshot = new Map(states);
    for (const l of [...listeners]) l();
  };

  deps.subscribe(() => {
    const s = deps.getSnapshot();
    let changed = false;
    if (s.startId !== lastStartId) {
      lastStartId = s.startId;
      if (states.size) {
        states.clear();
        changed = true;
      }
    }
    const h = getHintHighlight();
    if (h) {
      const same = s.lesson?.id === h.lessonId && s.step === h.step;
      if (!same || s.machine.done[s.step] === true) clearHintHighlight();
    }
    if (changed) publish();
  });

  const stateOf = (lessonId: string, step: number): HintState => states.get(hintKey(lessonId, step)) ?? initialHintState;

  return {
    subscribe(cb: () => void) {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    /** Stable between changes (for useSyncExternalStore). */
    getSnapshot: () => snapshot,
    get: stateOf,
    /** Next hint for the current step. Hint 3 also publishes the highlight. Returns the new state. */
    request(lesson: LessonV2, step: number): HintState {
      const before = stateOf(lesson.id, step);
      const after = request(before, deps.hintLimit(lesson, step));
      if (after === before) return before;
      states.set(hintKey(lesson.id, step), after);
      if (deps.getSnapshot().step === step) deps.dispatch({ t: 'hintRequested' });
      if (after.level === 3) {
        setHintHighlight({ lessonId: lesson.id, step, target: highlightFor(lesson, step, deps.validate(lesson, step)) });
      }
      publish();
      return after;
    },
    /** Explicit solution reveal. Refused (no state change) unless hint 3 was shown. */
    reveal(lesson: LessonV2, step: number): RevealResult {
      const res = revealSolution(stateOf(lesson.id, step));
      if (!res.revealed) return res;
      states.set(hintKey(lesson.id, step), res.state);
      if (deps.getSnapshot().step === step) deps.dispatch({ t: 'solutionRevealed' });
      publish();
      return res;
    },
    canReveal: (lessonId: string, step: number) => canRevealSolution(stateOf(lessonId, step)),
    content: buildHintContent,
    /** Forget everything (topic change does this automatically). */
    reset() {
      states.clear();
      clearHintHighlight();
      publish();
    },
  };
}

export const hintSession = createHintSession({
  subscribe: lessonSession.subscribe,
  getSnapshot: lessonSession.getSnapshot,
  dispatch: lessonSession.dispatch,
  validate: liveValidation,
  hintLimit: wiringHintLimit,
});
