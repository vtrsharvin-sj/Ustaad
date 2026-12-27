// Live circuit status for wire steps (task 9.7, requirements 3.4, 12.4, 13.10, 13.11).
// While a wire step is open, every change to the simulator's wires or components is re-validated
// (debounced 120 ms) with the deterministic validator. A 'build' step is completed when the circuit is
// complete; an 'inspect' step (pre-wired, "trace the wires") is only validated for display and is completed
// by the learner's acknowledgement, never by this service. No AI is involved.
import { validateCircuit, type ValidationContext, type ValidationResult } from '../core/circuitValidator';
import type { LessonEvent, LessonState } from '../core/lessonMachine';
import type { LessonV2 } from '../core/types';
import { getStepCircuit } from '../lessons/circuits';

/** Debounce between a wiring change and its re-validation. With validation itself this stays under 300 ms. */
export const CIRCUIT_DEBOUNCE_MS = 120;

export interface LiveCircuitSnapshot {
  lessonId: string;
  step: number;
  mode: 'build' | 'inspect';
  result: ValidationResult;
  /** Required connections currently satisfied / required in total. */
  satisfied: number;
  total: number;
  /** Epoch ms of the validation that produced this snapshot (the last one that changed the result). */
  checkedAt: number;
}

/** The slice of the lesson session this service needs. */
export interface LiveSessionLike {
  getSnapshot(): { lesson: LessonV2 | null; step: number; status: 'idle' | 'loading' | 'ready'; machine: LessonState };
  subscribe(cb: () => void): () => void;
  dispatch(event: LessonEvent): void;
}

export interface LiveCircuitDeps {
  session: LiveSessionLike;
  /** Calls cb whenever the simulator's wires, components or boards change. Returns an unsubscribe. */
  subscribeSimulator(cb: () => void): () => void;
  /** Validate the circuit currently in the simulator against the step's spec. */
  validate(lesson: LessonV2, step: number): ValidationResult | null;
  now(): number;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
}

const signature = (r: ValidationResult, mode: string): string =>
  JSON.stringify([mode, r.complete, r.connections.map((c) => c.status), r.mistakes]);

export function createLiveCircuit(deps: LiveCircuitDeps) {
  let snap: LiveCircuitSnapshot | null = null;
  let sig = '';
  let timer: unknown = null;
  let stops: Array<() => void> = [];
  const listeners = new Set<() => void>();

  function fresh(): LiveCircuitSnapshot | null {
    const s = deps.session.getSnapshot();
    if (!s.lesson || s.status !== 'ready') return null;
    if (s.lesson.steps[s.step]?.type !== 'wire') return null;
    const circuit = getStepCircuit(s.lesson.id, s.step);
    if (!circuit) return null;
    const result = deps.validate(s.lesson, s.step);
    if (!result) return null;
    return {
      lessonId: s.lesson.id,
      step: s.step,
      mode: circuit.mode,
      result,
      satisfied: result.connections.filter((c) => c.status === 'satisfied').length,
      total: result.connections.length,
      checkedAt: deps.now(),
    };
  }

  function cancel(): void {
    if (timer !== null) deps.clearTimer(timer);
    timer = null;
  }

  function publish(next: LiveCircuitSnapshot | null): void {
    const nextSig = next ? `${next.lessonId}#${next.step}:${signature(next.result, next.mode)}` : '';
    if (nextSig === sig) return;
    sig = nextSig;
    snap = next;
    listeners.forEach((l) => l());
  }

  /** Validate immediately and, for a build step whose circuit is complete, tell the lesson engine. */
  function validateNow(): LiveCircuitSnapshot | null {
    cancel();
    const next = fresh();
    publish(next);
    if (next && next.mode === 'build' && next.result.complete) {
      const m = deps.session.getSnapshot().machine;
      if (!m.done[next.step]) deps.session.dispatch({ t: 'circuitStatus', complete: true });
    }
    return next;
  }

  function schedule(): void {
    cancel();
    timer = deps.setTimer(() => {
      timer = null;
      validateNow();
    }, CIRCUIT_DEBOUNCE_MS);
  }

  return {
    getSnapshot: (): LiveCircuitSnapshot | null => snap,
    subscribe(cb: () => void) {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    validateNow,
    /** Begin watching the session and the simulator. Safe to call twice. */
    start(): () => void {
      if (stops.length) return () => {};
      stops = [deps.session.subscribe(schedule), deps.subscribeSimulator(schedule)];
      schedule();
      return () => {
        cancel();
        stops.forEach((s) => s());
        stops = [];
      };
    },
  };
}

/**
 * The circuit in the live simulator, checked against the step's spec. Board ids are mapped to the ids the
 * specs use (the first board of a kind is named after the kind, but a renamed one is mapped back).
 */
export function validateSimulatorCircuit(
  lesson: LessonV2,
  step: number,
  sim: {
    boards: ReadonlyArray<{ id: string; boardKind: string }>;
    components: ReadonlyArray<{ id: string; metadataId: string }>;
    nets(boardIdMap: Readonly<Record<string, string>> | undefined): ReadonlyMap<string, string>;
  },
  boardMapCache: { key: string; map: Record<string, string> | undefined } = { key: '', map: undefined },
): ValidationResult | null {
  const circuit = getStepCircuit(lesson.id, step);
  if (!circuit) return null;
  const live = sim.boards.find((b) => b.boardKind === lesson.board) ?? sim.boards[0];
  const key = live && live.id !== lesson.board ? live.id : '';
  if (boardMapCache.key !== key || (key !== '' && !boardMapCache.map)) {
    boardMapCache.key = key;
    boardMapCache.map = key ? { [key]: lesson.board } : undefined;
  }
  const ctx: ValidationContext = {
    boardIds: [lesson.board],
    breadboardIds: sim.components.filter((c) => /breadboard/i.test(c.metadataId)).map((c) => c.id),
  };
  return validateCircuit(sim.nets(boardMapCache.map), circuit.spec, ctx);
}
