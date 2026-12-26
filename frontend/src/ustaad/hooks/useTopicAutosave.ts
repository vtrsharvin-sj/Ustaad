import { useEffect } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import { lessonSession } from '../services/lessonSession';
import { topicWorkspace } from '../services/topicWorkspace';

/**
 * Autosaves the open topic's workspace (code, parts, wires, boards) while the lesson workspace is mounted.
 * Saves are debounced; pending changes are written when the tab is hidden or closed and when the page unmounts.
 * Changes made while a topic is loading or being reset are not learner edits and are ignored.
 */
export function useTopicAutosave(): void {
  useEffect(() => {
    const changed = () => {
      const snap = lessonSession.getSnapshot();
      if (!snap.lesson || snap.status !== 'ready') return;
      topicWorkspace.markDirty(snap.lesson, snap.step);
    };
    const unsubEditor = useEditorStore.subscribe((s, prev) => {
      if (s.fileGroups !== prev.fileGroups) changed();
    });
    const unsubSim = useSimulatorStore.subscribe((s, prev) => {
      if (s.components !== prev.components || s.wires !== prev.wires || s.boards.length !== prev.boards.length) changed();
    });
    const flush = () => void topicWorkspace.flush();
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      unsubEditor();
      unsubSim();
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
      flush();
    };
  }, []);
}
