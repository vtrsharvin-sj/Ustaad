import { useEffect } from 'react';
import { useCompileLogsStore } from '../../store/useCompileLogsStore';
import type { CompilationLog } from '../../utils/compilationLogger';
import { useUstaadLayoutStore } from '../stores/useUstaadLayoutStore';

const errorCount = (logs: CompilationLog[]) => logs.reduce((n, l) => n + (l.type === 'error' ? 1 : 0), 0);

/**
 * Opens the console dock when a compile error is logged, so errors are never hidden (task 7.10).
 * Only for Ustaad workspaces (`enabled`). Uses the in-memory default, so the learner's saved
 * panel preference is not overwritten.
 */
export function useConsoleAutoOpen(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    let seen = errorCount(useCompileLogsStore.getState().logs);
    return useCompileLogsStore.subscribe((state) => {
      const now = errorCount(state.logs);
      if (now > seen) useUstaadLayoutStore.getState().applyDefaults({ consoleOpen: true });
      seen = now;
    });
  }, [enabled]);
}
