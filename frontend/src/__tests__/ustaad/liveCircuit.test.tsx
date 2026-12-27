// @vitest-environment jsdom
// Task 9.7: live circuit status and objective signals, on the real simulator and compile stores.
// Validates: Requirements 3.2, 3.4, 3.5, 3.6, 12.4, 13.10, 13.11
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import { useCompileProgressStore } from '../../store/useCompileProgressStore';
import { getLesson } from '../../ustaad/lessons';
import { canAdvanceLabel } from '../../ustaad/core/lessonMachine';

vi.mock('../../ustaad/services/lessonLauncher', () => ({
  loadLessonIntoWorkspace: async () => true,
  openLessonPicker: () => {},
}));

import { createLessonSession, type SessionDeps } from '../../ustaad/services/lessonSession';
import { createLiveBindings } from '../../ustaad/services/lessonLive';
import { CIRCUIT_DEBOUNCE_MS } from '../../ustaad/services/liveCircuit';

const UNO = 'arduino-uno';
const comp = (id: string, metadataId: string) => ({ id, metadataId, x: 0, y: 0, properties: {} as Record<string, unknown> });
const wire = (id: string, a: [string, string], b: [string, string]) => ({
  id,
  start: { componentId: a[0], pinName: a[1], x: 0, y: 0 },
  end: { componentId: b[0], pinName: b[1], x: 0, y: 0 },
  waypoints: [],
  color: '#fff',
});
const board = (extra: Record<string, unknown> = {}) => ({
  id: UNO, boardKind: 'arduino-uno', running: false, compiledProgram: null, ...extra,
});

const deps: SessionDeps = {
  getLesson,
  loadWorkspace: async () => true,
  flushIfDirty: async () => {},
  readSaved: () => null,
  writeSaved: () => {},
};

let session: ReturnType<typeof createLessonSession>;
let bindings: ReturnType<typeof createLiveBindings>;
let stops: Array<() => void>;
let progress: Array<{ k: string; key: string }>;

const tick = (ms = CIRCUIT_DEBOUNCE_MS + 5) => vi.advanceTimersByTimeAsync(ms);
const done = (i: number) => session.getSnapshot().machine.done[i];

async function open(lessonId: string, step: number) {
  await session.start(lessonId, step);
  await tick();
}

beforeEach(() => {
  vi.useFakeTimers();
  useSimulatorStore.setState({
    components: [comp('r1', 'resistor'), comp('led1', 'led')] as never,
    wires: [],
    boards: [board()] as never,
    activeBoardId: UNO,
    running: false,
  });
  useCompileProgressStore.getState().reset();
  session = createLessonSession(deps);
  bindings = createLiveBindings(session);
  progress = [];
  session.onProgress((events) => progress.push(...events));
  stops = [bindings.liveCircuit.start(), bindings.objectiveSignals.start()];
});

afterEach(() => {
  stops.forEach((s) => s());
  vi.useRealTimers();
});

const addWires = (...ws: Array<ReturnType<typeof wire>>) => {
  for (const w of ws) useSimulatorStore.getState().addWire(w as never);
};
const W1 = wire('w1', [UNO, '5V'], ['r1', '1']);
const W2 = wire('w2', ['r1', '2'], ['led1', 'A']);
const W3 = wire('w3', ['led1', 'C'], [UNO, 'GND.1']);

describe('live circuit status on lesson l2 (build step)', () => {
  it('is not complete with no wires, and the Next button says Preview', async () => {
    await open('l2', 1);
    const snap = bindings.liveCircuit.getSnapshot();
    expect(snap).toMatchObject({ mode: 'build', satisfied: 0, total: 3 });
    expect(snap?.result.complete).toBe(false);
    expect(done(1)).toBe(false);
    expect(canAdvanceLabel(session.getSnapshot().machine)).toBe('preview');
  });

  it('completes the step within the debounce window once the three correct wires exist, and emits XP once', async () => {
    await open('l2', 1);
    addWires(W1, W2);
    await tick();
    expect(bindings.liveCircuit.getSnapshot()).toMatchObject({ satisfied: 2, total: 3 });
    expect(done(1)).toBe(false);
    addWires(W3);
    await tick(CIRCUIT_DEBOUNCE_MS + 5); // well inside 300 ms
    expect(bindings.liveCircuit.getSnapshot()?.result.complete).toBe(true);
    expect(done(1)).toBe(true);
    expect(canAdvanceLabel(session.getSnapshot().machine)).toBe('next');
    await tick(1000);
    expect(progress.filter((e) => e.k === 'step' && e.key === 'l2#1')).toHaveLength(1);
  });

  it('does not complete for a wrong pin', async () => {
    await open('l2', 1);
    addWires(W1, W2, wire('w3', ['led1', 'C'], [UNO, '7']));
    await tick();
    expect(bindings.liveCircuit.getSnapshot()?.result.complete).toBe(false);
    expect(done(1)).toBe(false);
  });

  it('does not complete for a reversed LED and reports the mistake', async () => {
    await open('l2', 1);
    addWires(W1, wire('w2', ['r1', '2'], ['led1', 'C']), wire('w3', ['led1', 'A'], [UNO, 'GND.1']));
    await tick();
    const r = bindings.liveCircuit.getSnapshot()?.result;
    expect(r?.complete).toBe(false);
    expect(r?.mistakes.map((m) => m.kind)).toContain('reversed');
    expect(done(1)).toBe(false);
  });

  it('validateNow checks on demand and completes a correct circuit without waiting', async () => {
    await open('l2', 1);
    addWires(W1, W2, W3);
    const r = bindings.liveCircuit.validateNow();
    expect(r?.result.complete).toBe(true);
    expect(done(1)).toBe(true);
  });

  it('keeps the learner wires and the completion after the step is done', async () => {
    await open('l2', 1);
    addWires(W1, W2, W3);
    await tick();
    useSimulatorStore.getState().setWires(useSimulatorStore.getState().wires.slice(0, 2));
    await tick();
    expect(done(1)).toBe(true);
    expect(useSimulatorStore.getState().wires).toHaveLength(2);
  });
});

describe('inspect step (pre-wired circuit) on l24', () => {
  it('is not completed by viewing a correct circuit, only by acknowledging', async () => {
    const lesson = getLesson('l24')!;
    useSimulatorStore.setState({
      components: [comp('pot1', 'potentiometer')] as never,
      wires: [
        wire('a', [UNO, '5V'], ['pot1', 'VCC']),
        wire('b', ['pot1', 'GND'], [UNO, 'GND.1']),
        wire('c', [UNO, 'A0'], ['pot1', 'SIG']),
      ] as never,
    });
    expect(lesson.steps[2].type).toBe('wire');
    await open('l24', 2);
    const snap = bindings.liveCircuit.getSnapshot();
    expect(snap?.mode).toBe('inspect');
    expect(snap?.result.complete).toBe(true);
    await tick(2000);
    expect(done(2)).toBe(false);
    expect(progress).toEqual([]);
    session.acknowledge();
    expect(done(2)).toBe(true);
    expect(progress.filter((e) => e.k === 'step')).toHaveLength(1);
  });
});

describe('compile and run signals', () => {
  const compile = async (outcome: 'success' | 'error') => {
    const s = useCompileProgressStore.getState();
    s.begin(UNO, 'Uno');
    await vi.advanceTimersByTimeAsync(20);
    useCompileProgressStore.getState().finish(UNO, outcome);
    await vi.advanceTimersByTimeAsync(20);
  };

  it('a failed compile never completes a code step; a clean one does', async () => {
    await open('l4', 2);
    expect(getLesson('l4')!.steps[2].type).toBe('code');
    await compile('error');
    expect(done(2)).toBe(false);
    expect(session.getSnapshot().machine.lastCompileOk).toBe(false);
    await compile('success');
    expect(done(2)).toBe(true);
    expect(progress.filter((e) => e.k === 'step' && e.key === 'l4#2')).toHaveLength(1);
  });

  it('a run step completes only after a clean compile and the simulation starting', async () => {
    await open('l4', 3);
    expect(getLesson('l4')!.steps[3].type).toBe('run');
    // Running with no clean compile behind it does nothing.
    useSimulatorStore.setState({ running: true });
    await tick();
    expect(done(3)).toBe(false);
    useSimulatorStore.setState({ running: false });
    await compile('error');
    useSimulatorStore.setState({ running: true });
    await tick();
    expect(done(3)).toBe(false);
    useSimulatorStore.setState({ running: false });
    await compile('success');
    expect(done(3)).toBe(false); // compiled but not started yet
    useSimulatorStore.setState({ running: true });
    await tick();
    expect(done(3)).toBe(true);
  });

  it('Run on an already-compiled program (no new build) still counts', async () => {
    await open('l4', 3);
    useSimulatorStore.setState({ boards: [board({ compiledProgram: ':00000001FF' })] as never });
    useSimulatorStore.setState({ running: true });
    await tick();
    expect(done(3)).toBe(true);
  });

  it('a compile result outside a code step is tracked but completes nothing', async () => {
    await open('l4', 0);
    await compile('success');
    expect(session.getSnapshot().machine.lastCompileOk).toBe(true);
    expect(done(0)).toBe(false);
    expect(progress).toEqual([]);
  });
});
