// Handlers for the Velxio editor controls, for the Ustaad beginner toolbar (7.5).
// They go through Velxio's existing editor-command registry: EditorToolbar and
// SimulatorCanvas register the real handlers while mounted, so nothing is duplicated.
import { hasEditorCommand, runEditorCommand } from '../../lib/editorCommands';
import { useSimulatorStore } from '../../store/useSimulatorStore';

export const editorActions = {
  compile: () => runEditorCommand('sim.compile'),
  run: () => runEditorCommand('sim.run'),
  stop: () => runEditorCommand('sim.stop'),
  resetBoard: () => runEditorCommand('sim.resetBoard'),
  toggleConsole: () => runEditorCommand('view.toggleConsole'),
  /** Zoom to fit: Velxio's "reset view" command. */
  zoomToFit: () => runEditorCommand('view.reset'),
  zoomIn: () => runEditorCommand('view.zoomIn'),
  zoomOut: () => runEditorCommand('view.zoomOut'),
  toggleSerial: () => useSimulatorStore.getState().toggleSerialMonitor(),
  /** True once EditorToolbar has registered Run (the editor is mounted). */
  isReady: () => hasEditorCommand('sim.run'),
};
