// Applies a tutor code suggestion to the learner's sketch, only when the learner asks (task 11.12).
// It writes through Velxio's editor store, like typing: the Monaco editor receives it as an edit, so Ctrl+Z
// restores the previous code, and the card keeps a snapshot for its own Undo button. Nothing here touches the
// lesson session or progress: a suggestion never completes a step.
import { useEditorStore } from '../../store/useEditorStore';
import { activeSketchFile } from './tutorContextReader';

/** The code in the editor right now, or null when there is no file to change. */
export function currentCode(): string | null {
  return activeSketchFile()?.content ?? null;
}

/** Replace the sketch with `code`. Returns the code that was replaced, or null when there was no file. */
export function applySuggestionCode(code: string): { before: string } | null {
  const f = activeSketchFile();
  if (!f) return null;
  useEditorStore.getState().setFileContent(f.id, code);
  return { before: f.content };
}

/** Put back the code that Apply replaced. */
export function restoreCode(before: string): boolean {
  const f = activeSketchFile();
  if (!f) return false;
  useEditorStore.getState().setFileContent(f.id, before);
  return true;
}
