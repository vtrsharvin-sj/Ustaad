import { useSyncExternalStore } from 'react';
import type { ValidationResult } from '../core/circuitValidator';
import { liveCircuit, ensureLiveBindings } from '../services/lessonLive';
import type { LiveCircuitSnapshot } from '../services/liveCircuit';

export interface CircuitStatus {
  /** The latest validation of the open wire step, or null when the step is not a wire step. */
  result: ValidationResult | null;
  checkedAt: number | null;
  lessonId: string | null;
  step: number | null;
  mode: 'build' | 'inspect' | null;
  satisfied: number;
  total: number;
  /** Validate the circuit right now (for Check my circuit). Completes a build step when it is correct. */
  validateNow: () => LiveCircuitSnapshot | null;
}

/** Live circuit status for the open wire step. The watchers run for the whole session once this module loads. */
export function useCircuitStatus(): CircuitStatus {
  ensureLiveBindings();
  const snap = useSyncExternalStore(liveCircuit.subscribe, liveCircuit.getSnapshot, liveCircuit.getSnapshot);
  return {
    result: snap?.result ?? null,
    checkedAt: snap?.checkedAt ?? null,
    lessonId: snap?.lessonId ?? null,
    step: snap?.step ?? null,
    mode: snap?.mode ?? null,
    satisfied: snap?.satisfied ?? 0,
    total: snap?.total ?? 0,
    validateNow: liveCircuit.validateNow,
  };
}
