// Circuit edit history (task 9.10, requirement 13.6): a bounded undo/redo stack of snapshots.
// Pure TypeScript: no React, DOM or storage. Snapshots are treated as immutable values.

/** What the history keeps for one state of the circuit. */
export interface CircuitSnapshot<C = unknown, W = unknown> {
  components: readonly C[];
  wires: readonly W[];
}

export const DEFAULT_HISTORY_DEPTH = 100;

export interface HistoryOptions<T> {
  /** Maximum number of states kept, the current one included. Default 100. */
  maxDepth?: number;
  /** Decides whether a recorded state is the same as the current one. Default: JSON equality. */
  equal?: (a: T, b: T) => boolean;
}

export interface History<T> {
  /** Add a new current state. Returns false (and changes nothing) when it equals the current state. */
  record(snapshot: T): boolean;
  /** Step back; returns the state to show, or null when there is nothing to undo. */
  undo(): T | null;
  /** Step forward; returns the state to show, or null when there is nothing to redo. */
  redo(): T | null;
  canUndo(): boolean;
  canRedo(): boolean;
  /** The current state, or null before the first record. */
  current(): T | null;
  /** Forget everything and start from `initial` (or empty). */
  reset(initial?: T): void;
  /** Number of states kept. */
  size(): number;
}

const jsonEqual = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

export function createHistory<T>(options: HistoryOptions<T> = {}): History<T> {
  const max = Math.max(2, Math.floor(options.maxDepth ?? DEFAULT_HISTORY_DEPTH));
  const equal = options.equal ?? jsonEqual;
  let states: T[] = [];
  let index = -1;
  return {
    record(snapshot) {
      if (index >= 0 && equal(states[index], snapshot)) return false;
      // Recording after an undo starts a new branch: the redo states are gone.
      states = states.slice(0, index + 1);
      states.push(snapshot);
      if (states.length > max) states = states.slice(states.length - max);
      index = states.length - 1;
      return true;
    },
    undo() {
      if (index <= 0) return null;
      index -= 1;
      return states[index];
    },
    redo() {
      if (index < 0 || index >= states.length - 1) return null;
      index += 1;
      return states[index];
    },
    canUndo: () => index > 0,
    canRedo: () => index >= 0 && index < states.length - 1,
    current: () => (index >= 0 ? states[index] : null),
    reset(initial) {
      states = initial === undefined ? [] : [initial];
      index = states.length - 1;
    },
    size: () => states.length,
  };
}
