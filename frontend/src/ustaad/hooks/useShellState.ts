import { useEffect, useState, useSyncExternalStore } from 'react';
import { useProgressSnapshot } from './useProgress';
import { getResolvedTheme, setThemeMode, subscribeTheme, type ResolvedTheme } from '../../lib/theme';
import { getStorageMode, initStorage, onStorageModeChange } from '../services/storage/db';
import type { StorageMode } from '../services/storage/types';

/** Resolved light or dark theme. Velxio's theme module stays the single source of truth. */
export function useResolvedTheme(): [ResolvedTheme, (t: ResolvedTheme) => void] {
  const theme = useSyncExternalStore(subscribeTheme, getResolvedTheme, () => 'dark' as ResolvedTheme);
  return [theme, setThemeMode];
}

/** Storage backend in use. Opens storage on first use so the memory fallback is detected early. */
export function useStorageMode(): StorageMode {
  const [mode, setMode] = useState<StorageMode>(getStorageMode());
  useEffect(() => {
    const off = onStorageModeChange(setMode);
    initStorage().catch(() => {
      /* initStorage already falls back to memory; nothing to do */
    });
    setMode(getStorageMode());
    return off;
  }, []);
  return mode;
}

/** Learner display name from the progress profile, or undefined when there is none. */
export function useDisplayName(): string | undefined {
  const { doc } = useProgressSnapshot();
  return doc.profile.displayName?.trim() || undefined;
}