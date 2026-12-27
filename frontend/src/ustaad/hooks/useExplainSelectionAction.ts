// Adds "Explain this with Ustaad" to the Monaco context menu in lesson workspaces (task 11.12).
// `enabled` is false in Velxio's own workspace, which stays untouched.
import { useEffect } from 'react';
import type { editor as MonacoEditor } from 'monaco-editor';
import { ustaadI18n } from '../i18n/instance';
import { registerSelectionReader, requestExplainSelection } from '../services/editorSelection';

export const EXPLAIN_ACTION_ID = 'ustaad.explainSelection';

export function useExplainSelectionAction(instance: MonacoEditor.IStandaloneCodeEditor | null, enabled: boolean): void {
  useEffect(() => {
    if (!instance || !enabled) return;
    const selected = (): string => {
      const model = instance.getModel();
      const sel = instance.getSelection();
      return model && sel && !sel.isEmpty() ? model.getValueInRange(sel) : '';
    };
    const unregister = registerSelectionReader(selected);
    const action = instance.addAction({
      id: EXPLAIN_ACTION_ID,
      label: ustaadI18n.t('tutor.explainWithUstaad'),
      contextMenuGroupId: 'navigation',
      contextMenuOrder: 0,
      precondition: 'editorHasSelection',
      run: () => requestExplainSelection(selected()),
    });
    return () => {
      unregister();
      action.dispose();
    };
  }, [instance, enabled]);
}
