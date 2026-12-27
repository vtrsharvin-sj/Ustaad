// Seam between the Monaco editor and the tutor (task 11.12).
// The editor (in a lesson workspace) registers a reader for its current selection and emits "explain this"
// requests from its context menu. The tutor listens. Neither imports the other.

type SelectionReader = () => string;

let reader: SelectionReader | null = null;
const listeners = new Set<(code: string) => void>();

/** Registered by the editor while mounted. Returns an unregister function. */
export function registerSelectionReader(fn: SelectionReader): () => void {
  reader = fn;
  return () => {
    if (reader === fn) reader = null;
  };
}

/** The code currently selected in the editor, trimmed; '' when nothing is selected. */
export function getSelectedCode(): string {
  try {
    return (reader?.() ?? '').trim();
  } catch {
    return '';
  }
}

/** Ask the tutor to explain `code` (the editor's context-menu action). */
export function requestExplainSelection(code: string): void {
  for (const l of [...listeners]) l(code);
}

export function onExplainSelection(cb: (code: string) => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}
