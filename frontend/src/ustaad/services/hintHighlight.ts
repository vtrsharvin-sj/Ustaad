// Hint highlight store (task 9.12). Hint 3 publishes WHAT to point at; the wiring overlay (9.8)
// and the editor decorations render it. This module only holds the value.
//
// Interface for renderers:
//   getHintHighlight(): HintHighlight | null
//     { lessonId, step, target }  target is a HintTarget (core/hintMachine.ts):
//       { kind: 'pins', a: PinRef[], b: PinRef[], preferred: [PinRef, PinRef], label, connectionId }
//           ring the pins in any difficulty; `preferred` is one pin per end.
//       { kind: 'line', line }   1-based editor line to decorate
//   subscribeHintHighlight(cb): unsubscribe   (use with useSyncExternalStore; see hooks/useHintHighlight)
// It is cleared when the step, the topic or the circuit state changes (done by hintSession).

import type { HintTarget } from '../core/hintMachine';

export interface HintHighlight {
  lessonId: string;
  step: number;
  target: HintTarget;
}

let current: HintHighlight | null = null;
const listeners = new Set<() => void>();

export const getHintHighlight = (): HintHighlight | null => current;

export function setHintHighlight(value: HintHighlight | null): void {
  if (value && value.target.kind === 'none') value = null;
  if (current === value) return;
  current = value;
  for (const l of [...listeners]) l();
}

export const clearHintHighlight = (): void => setHintHighlight(null);

export function subscribeHintHighlight(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}
