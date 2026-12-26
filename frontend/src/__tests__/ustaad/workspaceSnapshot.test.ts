// @vitest-environment jsdom
// Task 7.7: captureWorkspace / applyWorkspace round trip against Velxio's real stores.
import { describe, it, expect, beforeEach } from 'vitest';
import { useEditorStore } from '../../store/useEditorStore';
import { getBoardSimulator, useSimulatorStore } from '../../store/useSimulatorStore';
import { useProjectStore } from '../../store/useProjectStore';
import { getLesson } from '../../ustaad/lessons';
import { loadLessonIntoWorkspace } from '../../ustaad/services/lessonLauncher';
import { applyWorkspace, captureWorkspace } from '../../ustaad/services/workspaceSnapshot';
import { clearWorkspaceForStarter } from '../../components/editor/NewProjectDialog';

const wireKey = (w: { start: { componentId: string; pinName: string }; end: { componentId: string; pinName: string } }) =>
  `${w.start.componentId}.${w.start.pinName}>${w.end.componentId}.${w.end.pinName}`;

beforeEach(() => {
  clearWorkspaceForStarter();
});

describe('applyWorkspace', () => {
  it('restores code, parts, wires and boards that were captured', async () => {
    const lesson = getLesson('l2')!;
    expect(await loadLessonIntoWorkspace(lesson)).toBe(true);
    const sim = useSimulatorStore.getState();
    expect(sim.components.length).toBeGreaterThan(0);
    // The learner draws the wires of this topic.
    const end = (componentId: string, pinName: string) => ({ componentId, pinName, x: 0, y: 0 });
    sim.setWires([
      { id: 'w1', start: end('arduino-uno', '5V'), end: end('r1', '1'), color: '#ff0000', waypoints: [] },
      { id: 'w2', start: end('r1', '2'), end: end('led1', 'A'), color: '#00ff00', waypoints: [] },
    ]);
    expect(useSimulatorStore.getState().wires).toHaveLength(2);

    // The learner edits the code.
    const ed = useEditorStore.getState();
    ed.setCode('// my own change\nvoid setup() {}\nvoid loop() {}');
    const saved = captureWorkspace();
    // It survives a JSON round trip, which is what IndexedDB does to it.
    const stored = JSON.parse(JSON.stringify(saved)) as typeof saved;

    // Something else takes over the workspace.
    clearWorkspaceForStarter();
    expect(useSimulatorStore.getState().components).toHaveLength(0);

    applyWorkspace(stored);

    const after = captureWorkspace();
    expect(after.files).toEqual(saved.files);
    expect(after.activeGroupId).toBe(saved.activeGroupId);
    expect(after.activeBoardId).toBe(saved.activeBoardId);
    expect(after.components).toEqual(saved.components);
    expect((after.boards as { id: string; boardKind: string }[]).map((b) => [b.id, b.boardKind])).toEqual(
      (saved.boards as { id: string; boardKind: string }[]).map((b) => [b.id, b.boardKind]),
    );
    expect(useSimulatorStore.getState().wires.map(wireKey).sort()).toEqual(
      (saved.wires as Parameters<typeof wireKey>[0][]).map(wireKey).sort(),
    );
    expect(useEditorStore.getState().files.some((f) => f.content.includes('// my own change'))).toBe(true);
  });

  it('re-creates each board through addBoard so it has a simulator to run', async () => {
    await loadLessonIntoWorkspace(getLesson('l2')!);
    const saved = captureWorkspace();
    clearWorkspaceForStarter();
    applyWorkspace(saved);
    const boardId = useSimulatorStore.getState().activeBoardId!;
    expect(boardId).toBeTruthy();
    expect(getBoardSimulator(boardId)).toBeTruthy();
    expect(useSimulatorStore.getState().boards.every((b) => !b.running)).toBe(true);
  });

  it('detaches a saved Velxio project so autosave cannot overwrite it', async () => {
    await loadLessonIntoWorkspace(getLesson('l2')!);
    const saved = captureWorkspace();
    useProjectStore.setState({
      currentProject: { id: 'proj-1', slug: 'mine', name: 'Mine' } as never,
    });
    applyWorkspace(saved);
    expect(useProjectStore.getState().currentProject).toBeNull();
  });

  it('restores a multi-board-kind lesson (Mega, lesson 44)', async () => {
    const lesson = getLesson('l44')!;
    await loadLessonIntoWorkspace(lesson);
    const saved = captureWorkspace();
    clearWorkspaceForStarter();
    applyWorkspace(saved);
    expect(useSimulatorStore.getState().boards.map((b) => b.boardKind)).toEqual(
      (saved.boards as { boardKind: string }[]).map((b) => b.boardKind),
    );
    expect(captureWorkspace().components).toEqual(saved.components);
  });
});
