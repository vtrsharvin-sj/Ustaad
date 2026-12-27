import { useSyncExternalStore } from 'react';
import { circuitCelebration } from '../services/circuitCelebrationLive';
import type { Celebration } from '../services/circuitCelebration';

/** The open circuit celebration, or null. Lives outside React, so it survives panel remounts. */
export function useCircuitCelebration(): Celebration | null {
  return useSyncExternalStore(circuitCelebration.subscribe, circuitCelebration.getSnapshot, circuitCelebration.getSnapshot);
}
