import { useAutosave } from './useAutosave';
import { lessonSession } from '../services/lessonSession';
import { topicWorkspace } from '../services/topicWorkspace';

/**
 * Autosaves the open topic's workspace (code, parts, wires, boards) while the lesson workspace is mounted.
 * Saves are debounced; pending changes are written when the tab is hidden or closed and when the page unmounts.
 * Changes made while a topic is loading or being reset are not learner edits and are ignored.
 */
export function useTopicAutosave(): void {
  useAutosave({
    onChange() {
      const snap = lessonSession.getSnapshot();
      if (!snap.lesson || snap.status !== 'ready') return;
      topicWorkspace.markDirty(snap.lesson, snap.step);
    },
    flush: () => void topicWorkspace.flush(),
    journal: () => topicWorkspace.journalNow(),
  });
}
