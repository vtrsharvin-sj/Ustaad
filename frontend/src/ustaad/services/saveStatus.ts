// Save status of the open workspace. Autosave (task 7.7) feeds it; until something is fed the
// state is 'idle' and the header shows nothing, so it never claims a save that did not happen.
import { useSyncExternalStore } from 'react';

export type SaveState = 'idle' | 'saving' | 'saved' | 'offline' | 'error' | 'memory';

let state: SaveState = 'idle';
const listeners = new Set<() => void>();

export const saveStatus = {
  get: (): SaveState => state,
  set(next: SaveState): void {
    if (next === state) return;
    state = next;
    for (const l of listeners) l();
  },
  /** Back to 'idle' (for example when a different workspace opens). */
  reset(): void {
    saveStatus.set('idle');
  },
  subscribe(fn: () => void): () => void {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },
};

export function useSaveStatus(): SaveState {
  return useSyncExternalStore(saveStatus.subscribe, saveStatus.get, () => 'idle' as SaveState);
}
