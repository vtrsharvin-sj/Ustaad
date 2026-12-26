import { useCallback, useSyncExternalStore } from 'react';
import {
  DEFAULT_PREFS,
  getPrefsSnapshot,
  subscribePrefs,
  updatePrefs,
  type Prefs,
} from '../services/storage/prefs';

/** Preferences (localStorage `ustaad-prefs-v1`) with live updates and a partial-update setter. */
export function usePrefs(): [Prefs, (patch: Partial<Prefs>) => void] {
  const prefs = useSyncExternalStore(subscribePrefs, getPrefsSnapshot, () => DEFAULT_PREFS);
  const update = useCallback((patch: Partial<Prefs>) => {
    updatePrefs(patch);
  }, []);
  return [prefs, update];
}
