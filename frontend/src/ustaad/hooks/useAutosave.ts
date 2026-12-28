import { useEffect, useRef } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { useSimulatorStore } from '../../store/useSimulatorStore';

export interface WorkspaceAutosaveHandlers {
  /** The learner changed code, parts, wires or boards. */
  onChange(): void;
  /** Save pending changes now. */
  flush(): void;
  /** Refresh the synchronous crash-safe copy of unsaved work. */
  journal(): void;
}

/** Changes in board id, kind, position or file group count as edits; run state and serial output do not. */
const boardsSignature = (boards: ReadonlyArray<{ id: string; boardKind: string; x: number; y: number; activeFileGroupId?: string }>): string =>
  boards.map((b) => `${b.id}|${b.boardKind}|${b.x}|${b.y}|${b.activeFileGroupId ?? ''}`).join(';');

/**
 * Feeds an autosave engine from Velxio's stores and the page lifecycle while the calling workspace is mounted.
 *  - code, parts, wires and boards changing -> onChange (the engine debounces)
 *  - tab hidden, pagehide, beforeunload -> journal (sync copy) and flush (async save)
 *  - unmount -> flush
 */
export function useAutosave(handlers: WorkspaceAutosaveHandlers): void {
  const ref = useRef(handlers);
  useEffect(() => {
    ref.current = handlers;
  });
  useEffect(() => {
    const changed = () => ref.current.onChange();
    const unsubEditor = useEditorStore.subscribe((s, prev) => {
      if (s.fileGroups !== prev.fileGroups) changed();
    });
    const unsubSim = useSimulatorStore.subscribe((s, prev) => {
      if (s.components !== prev.components || s.wires !== prev.wires) return changed();
      if (s.boards !== prev.boards && (s.boards.length !== prev.boards.length || boardsSignature(s.boards) !== boardsSignature(prev.boards))) changed();
    });
    const leave = () => {
      ref.current.journal();
      ref.current.flush();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') leave();
    };
    window.addEventListener('pagehide', leave);
    window.addEventListener('beforeunload', leave);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      unsubEditor();
      unsubSim();
      window.removeEventListener('pagehide', leave);
      window.removeEventListener('beforeunload', leave);
      document.removeEventListener('visibilitychange', onVisibility);
      ref.current.flush();
    };
  }, []);
}
