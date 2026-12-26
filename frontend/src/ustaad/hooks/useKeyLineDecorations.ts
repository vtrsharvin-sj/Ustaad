import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { editor as MonacoEditor } from 'monaco-editor';
import { keyLines } from '../core/keyLines';
import { applyKeyLineDecorations } from '../editor/ustaadMonaco';
import { lessonSession } from '../services/lessonSession';
import '../editor/keyLines.css';

/** True while the current topic step is a code step. */
export function useIsCodeStep(): boolean {
  return useSyncExternalStore(
    lessonSession.subscribe,
    () => {
      const s = lessonSession.getSnapshot();
      return s.lesson?.steps[s.step]?.type === 'code';
    },
    () => false,
  );
}

/**
 * Highlights the key lines of the sketch in the editor while the step is a code step.
 * `enabled` is false in Velxio's own workspace, which is left untouched.
 */
export function useKeyLineDecorations(instance: MonacoEditor.IStandaloneCodeEditor | null, enabled: boolean): void {
  const codeStep = useIsCodeStep();
  const ids = useRef<string[]>([]);
  useEffect(() => {
    if (!instance) return;
    const model = () => instance.getModel();
    const apply = () => {
      const m = model();
      if (!m) return;
      ids.current = applyKeyLineDecorations(instance, ids.current, enabled && codeStep ? keyLines(m.getValue()) : []);
    };
    apply();
    if (!enabled || !codeStep) return;
    const sub = instance.onDidChangeModelContent(apply);
    return () => {
      sub.dispose();
      if (model()) ids.current = applyKeyLineDecorations(instance, ids.current, []);
    };
  }, [instance, enabled, codeStep]);
}
