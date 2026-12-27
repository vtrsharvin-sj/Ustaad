import { useSyncExternalStore } from 'react';
import { getHintHighlight, subscribeHintHighlight, type HintHighlight } from '../services/hintHighlight';

/** The current hint-3 highlight, or null. See services/hintHighlight.ts for the shape. */
export function useHintHighlight(): HintHighlight | null {
  return useSyncExternalStore(subscribeHintHighlight, getHintHighlight, getHintHighlight);
}
