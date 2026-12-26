import { useCallback, useEffect } from 'react';
import { usePrefs } from './usePrefs';
import { useUstaadLayoutStore } from '../stores/useUstaadLayoutStore';

export type UstaadWorkspaceMode = 'beginner' | 'advanced';
export type WorkspaceContext = 'lesson' | 'project';

/**
 * Beginner/Advanced mode for Ustaad workspaces.
 * Topics (`lesson`) default to Beginner (prefs.workspaceMode); personal projects (`project`) default to
 * Advanced (prefs.projectWorkspaceMode) until the learner chooses otherwise.
 * Setting the mode writes only Ustaad preferences and the Ustaad layout store. It never touches
 * Velxio's simulator or editor stores, so code, wires and a running simulation survive a switch.
 */
export function useWorkspaceMode(context: WorkspaceContext = 'lesson'): [UstaadWorkspaceMode, (m: UstaadWorkspaceMode) => void] {
  const [prefs, updatePrefs] = usePrefs();
  const mode = context === 'project' ? prefs.projectWorkspaceMode : prefs.workspaceMode;
  const mirror = useUstaadLayoutStore((s) => s.setWorkspaceMode);
  useEffect(() => mirror(mode), [mirror, mode]);
  const setMode = useCallback(
    (m: UstaadWorkspaceMode) => {
      updatePrefs(context === 'project' ? { projectWorkspaceMode: m } : { workspaceMode: m });
      mirror(m);
    },
    [context, updatePrefs, mirror],
  );
  return [mode, setMode];
}
