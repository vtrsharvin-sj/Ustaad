// Read / apply a snapshot of Velxio's workspace stores (files, components, wires, boards).
// Used by per-topic workspaces (task 7.7). Everything stored is JSON-clonable so it fits LessonWorkspaceDoc.
import { clearWorkspaceForStarter } from '../../components/editor/NewProjectDialog';
import { useEditorStore } from '../../store/useEditorStore';
import { useElectricalStore } from '../../store/useElectricalStore';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import type { BoardInstance } from '../../types/board';

export interface WorkspaceSnapshot {
  /** File groups keyed by group id (one group per board). */
  files: Record<string, { name: string; content: string }[]>;
  activeGroupId: string;
  components: unknown[];
  wires: unknown[];
  boards: unknown[];
  activeBoardId: string | null;
}

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

export function captureWorkspace(): WorkspaceSnapshot {
  const ed = useEditorStore.getState();
  const sim = useSimulatorStore.getState();
  const files: WorkspaceSnapshot['files'] = {};
  for (const [gid, list] of Object.entries(ed.fileGroups)) {
    files[gid] = list.map((f) => ({ name: f.name, content: f.content }));
  }
  return {
    files,
    activeGroupId: ed.activeGroupId,
    components: clone(sim.components),
    wires: clone(sim.wires),
    boards: clone(sim.boards),
    activeBoardId: sim.activeBoardId,
  };
}

/** Board fields that describe a running session, not the learner's setup. They are rebuilt by Run. */
const RUNTIME_BOARD_FIELDS = [
  'id', 'boardKind', 'x', 'y', 'activeFileGroupId', 'running', 'piBooted', 'engineMode',
  'compiledProgram', 'serialOutput', 'serialBaudRate', 'serialLink', 'serialMonitorOpen',
] as const;

/**
 * Put a snapshot back into the stores, the way a loader does: the canvas is cleared first (which also
 * detaches any saved Velxio project so autosave cannot overwrite it), boards are re-created through
 * `addBoard` so each gets its simulator and pin manager, then the saved files, parts and wires are applied.
 * The program is not compiled; Run does that.
 */
export function applyWorkspace(snap: WorkspaceSnapshot): void {
  clearWorkspaceForStarter();
  useElectricalStore.getState().setPaused(false);

  const savedBoards = clone(snap.boards) as Partial<BoardInstance>[];
  for (const b of savedBoards) {
    if (!b.id || !b.boardKind) continue;
    useSimulatorStore.getState().addBoard(b.boardKind, b.x ?? 0, b.y ?? 0, b.id);
    const settings: Record<string, unknown> = { ...b };
    for (const k of RUNTIME_BOARD_FIELDS) delete settings[k];
    if (Object.keys(settings).length) useSimulatorStore.getState().updateBoard(b.id, settings as Partial<BoardInstance>);
  }

  // addBoard seeds a default sketch for each board; the saved files replace every group at once.
  useEditorStore.getState().replaceFileGroups(snap.files);
  if (snap.activeGroupId && snap.files[snap.activeGroupId]) useEditorStore.getState().setActiveGroup(snap.activeGroupId);

  const sim = useSimulatorStore.getState();
  if (snap.activeBoardId && sim.boards.some((b) => b.id === snap.activeBoardId)) sim.setActiveBoardId(snap.activeBoardId);
  sim.setComponents(clone(snap.components) as Parameters<typeof sim.setComponents>[0]);
  sim.setWires(clone(snap.wires) as Parameters<typeof sim.setWires>[0]);
  useSimulatorStore.getState().recalculateAllWirePositions();
  // setActiveBoardId points the editor at that board's group; the saved choice wins.
  if (snap.activeGroupId && snap.files[snap.activeGroupId]) useEditorStore.getState().setActiveGroup(snap.activeGroupId);
}