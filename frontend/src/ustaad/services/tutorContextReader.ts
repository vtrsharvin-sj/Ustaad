// Reads the circuit and code the learner has right now, for the tutor's chat context. It reads the stores when
// a message is sent instead of subscribing, so dragging a part on the canvas never re-renders the tutor.
// The payload itself is built by the pure core/tutorContext.ts (task 11.12).
import { useSimulatorStore } from '../../store/useSimulatorStore';
import { useEditorStore } from '../../store/useEditorStore';
import { useCompileLogsStore } from '../../store/useCompileLogsStore';
import type { TutorContextInput } from '../core/tutorContext';

export type CircuitSnapshot = Pick<TutorContextInput, 'board' | 'components' | 'wires' | 'sketch' | 'compileErrors' | 'running'>;

/** The sketch file the learner edits: the first .ino, else the first file. */
export function activeSketchFile(): { id: string; name: string; content: string } | null {
  const files = useEditorStore.getState().files;
  const f = files.find((x) => x.name.endsWith('.ino')) ?? files[0];
  return f ? { id: f.id, name: f.name, content: f.content } : null;
}

export function readCircuitSnapshot(): CircuitSnapshot {
  const sim = useSimulatorStore.getState();
  const board = sim.boards.find((b) => b.id === sim.activeBoardId) ?? sim.boards[0];
  const errors = useCompileLogsStore.getState().logs.filter((l) => l.type === 'error');
  return {
    board: board?.boardKind ?? 'none',
    components: sim.components,
    wires: sim.wires,
    sketch: activeSketchFile()?.content ?? '',
    compileErrors: errors.map((l) => l.message),
    running: sim.running,
  };
}
