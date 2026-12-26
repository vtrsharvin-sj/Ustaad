// Read / apply a snapshot of Velxio's workspace stores (files, components, wires, boards).
// Used later (task 7.7) to restore a per-lesson workspace; the lesson session does not
// call apply yet. Everything stored is JSON-clonable so it fits LessonWorkspaceDoc.
import { useEditorStore } from '../../store/useEditorStore';
import { useSimulatorStore } from '../../store/useSimulatorStore';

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

/** Put a snapshot back into the stores. Stops running boards first. */
export function applyWorkspace(snap: WorkspaceSnapshot): void {
  const sim = useSimulatorStore.getState();
  sim.boards.forEach((b) => sim.stopBoard(b.id));
  useEditorStore.getState().replaceFileGroups(snap.files);
  if (snap.activeGroupId) useEditorStore.getState().setActiveGroup(snap.activeGroupId);
  useSimulatorStore.setState({
    boards: clone(snap.boards) as ReturnType<typeof useSimulatorStore.getState>['boards'],
    activeBoardId: snap.activeBoardId,
  });
  const s = useSimulatorStore.getState();
  s.setComponents(clone(snap.components) as Parameters<typeof s.setComponents>[0]);
  s.setWires(clone(snap.wires) as Parameters<typeof s.setWires>[0]);
}
