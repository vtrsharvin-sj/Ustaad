// Circuit undo / redo / reset for the lesson workspace (task 9.10, requirements 13.6 and 13.7).
// Keeps a snapshot history of the simulator store's components and wires. Boards are never touched.
// Edits are recorded after they settle (a drag is one entry); hydration (a topic or example loading) resets
// the history instead of being recorded. Undo and redo write through the store behind a guard flag so they
// are not recorded again. Nothing here touches ProjectRepo.
import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import { createHistory, type CircuitSnapshot } from '../core/history';

type SimState = ReturnType<typeof useSimulatorStore.getState>;
export type StoreSnapshot = CircuitSnapshot<SimState['components'][number], SimState['wires'][number]>;

/** Wait this long after the last change before recording, so a drag is one entry. */
export const RECORD_DEBOUNCE_MS = 150;
/** Changes this soon after a load are the loader settling: they join the baseline, not the history. */
export const QUIET_AFTER_HYDRATION_MS = 600;

export function takeSnapshot(s: Pick<SimState, 'components' | 'wires'>): StoreSnapshot {
  return { components: s.components, wires: s.wires };
}

/** What counts as a change: ids, kinds, positions, properties, wire ends and colours. Not routed waypoints. */
export function snapshotSignature(snap: StoreSnapshot): string {
  return JSON.stringify([
    snap.components.map((c) => [c.id, c.metadataId, c.x, c.y, c.properties]),
    snap.wires.map((w) => [w.id, w.start.componentId, w.start.pinName, w.end.componentId, w.end.pinName, w.color, w.bb ? 1 : 0]),
  ]);
}

export interface UseCircuitHistoryOptions {
  /** A new topic starts a new history. */
  topicKey: string;
  /** The circuit Reset circuit goes back to (support wires kept). Null: Reset is unavailable. */
  getStartingCircuit?: () => StoreSnapshot | null;
}

export interface CircuitHistoryApi {
  canUndo: boolean;
  canRedo: boolean;
  canReset: boolean;
  /** A wire is selected on the canvas. */
  canDeleteWire: boolean;
  undo: () => boolean;
  redo: () => boolean;
  /** Restore the starting circuit. The caller asks for confirmation first. Recorded, so Undo can bring the work back. */
  resetCircuit: () => boolean;
  deleteSelectedWire: () => boolean;
}

export function useCircuitHistory({ topicKey, getStartingCircuit }: UseCircuitHistoryOptions): CircuitHistoryApi {
  const history = useMemo(
    () => createHistory<StoreSnapshot>({ maxDepth: 100, equal: (a, b) => snapshotSignature(a) === snapshotSignature(b) }),
    [],
  );
  const [, bump] = useReducer((n: number) => n + 1, 0);
  const applying = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hydratedAt = useRef(0);
  const startingRef = useRef(getStartingCircuit);
  useEffect(() => {
    startingRef.current = getStartingCircuit;
  });

  const clearTimer = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }, []);

  /** Record a change that is waiting for its debounce now. */
  const flush = useCallback(() => {
    if (timer.current === null) return;
    clearTimer();
    history.record(takeSnapshot(useSimulatorStore.getState()));
  }, [clearTimer, history]);

  const apply = useCallback((snap: StoreSnapshot) => {
    applying.current = true;
    try {
      const s = useSimulatorStore.getState();
      s.setComponents([...snap.components]);
      useSimulatorStore.getState().setWires([...snap.wires]);
    } finally {
      applying.current = false;
    }
  }, []);

  // A new topic starts with the circuit on the canvas as its baseline.
  useEffect(() => {
    clearTimer();
    hydratedAt.current = Date.now();
    history.reset(takeSnapshot(useSimulatorStore.getState()));
    bump();
  }, [topicKey, clearTimer, history]);

  useEffect(() => {
    const unsub = useSimulatorStore.subscribe((s, prev) => {
      if (applying.current) return;
      const rebaseline = () => {
        clearTimer();
        history.reset(takeSnapshot(useSimulatorStore.getState()));
        bump();
      };
      if (s.hydrationSeq !== prev.hydrationSeq) {
        hydratedAt.current = Date.now();
        rebaseline();
        return;
      }
      if (s.components === prev.components && s.wires === prev.wires) {
        if (s.selectedWireId !== prev.selectedWireId) bump();
        return;
      }
      const settling = Date.now() - hydratedAt.current < QUIET_AFTER_HYDRATION_MS;
      clearTimer();
      timer.current = setTimeout(() => {
        timer.current = null;
        if (settling) history.reset(takeSnapshot(useSimulatorStore.getState()));
        else history.record(takeSnapshot(useSimulatorStore.getState()));
        bump();
      }, RECORD_DEBOUNCE_MS);
    });
    return () => {
      unsub();
      clearTimer();
    };
  }, [clearTimer, history]);

  const undo = useCallback(() => {
    flush();
    const snap = history.undo();
    if (!snap) {
      bump();
      return false;
    }
    apply(snap);
    bump();
    return true;
  }, [apply, flush, history]);

  const redo = useCallback(() => {
    flush();
    const snap = history.redo();
    if (!snap) {
      bump();
      return false;
    }
    apply(snap);
    bump();
    return true;
  }, [apply, flush, history]);

  const resetCircuit = useCallback(() => {
    const start = startingRef.current?.() ?? null;
    if (!start) return false;
    flush();
    apply(start);
    history.record(takeSnapshot(useSimulatorStore.getState()));
    bump();
    return true;
  }, [apply, flush, history]);

  const deleteSelectedWire = useCallback(() => {
    const s = useSimulatorStore.getState();
    if (!s.selectedWireId) return false;
    s.recordRemoveWire(s.selectedWireId);
    return true;
  }, []);

  // Ctrl+Z, Ctrl+Y and Ctrl+Shift+Z. Runs before Velxio's own handler (capture phase) and replaces it while a
  // lesson workspace is open, so one key press never undoes twice. Typing fields and the code editor keep theirs.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      const isUndo = k === 'z' && !e.shiftKey;
      const isRedo = k === 'y' || (k === 'z' && e.shiftKey);
      if (!isUndo && !isRedo) return;
      const t = e.target as HTMLElement | null;
      if (t && typeof t.closest === 'function') {
        if (t.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], .monaco-editor')) return;
      }
      e.preventDefault();
      e.stopPropagation();
      if (isUndo) undo();
      else redo();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [undo, redo]);

  const selectedWire = useSimulatorStore((s) => s.selectedWireId);
  return {
    canUndo: history.canUndo(),
    canRedo: history.canRedo(),
    canReset: !!getStartingCircuit,
    canDeleteWire: selectedWire !== null,
    undo,
    redo,
    resetCircuit,
    deleteSelectedWire,
  };
}
