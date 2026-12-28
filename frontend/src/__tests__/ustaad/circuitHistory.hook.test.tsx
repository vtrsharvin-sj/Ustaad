// @vitest-environment jsdom
// useCircuitHistory against the real simulator store (task 9.10).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import {
  RECORD_DEBOUNCE_MS,
  takeSnapshot,
  useCircuitHistory,
  type CircuitHistoryApi,
} from '../../ustaad/hooks/useCircuitHistory';
import { startingCircuitFor } from '../../ustaad/pages/LessonWorkspace';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const part = (id: string) => ({ id, metadataId: 'wokwi-led', x: 10, y: 10, properties: {} });
const wire = (id: string, bb = false) => ({
  id,
  start: { componentId: 'a', pinName: 'A', x: 0, y: 0 },
  end: { componentId: 'b', pinName: 'B', x: 5, y: 5 },
  waypoints: [],
  color: 'red',
  ...(bb ? { bb: true } : {}),
});

let api: CircuitHistoryApi;
let root: Root;
let host: HTMLDivElement;
let starter: (() => ReturnType<typeof takeSnapshot> | null) | undefined;

function Probe({ topic }: { topic: string }) {
  // Test probe: exposes the hook's API to the test body.
  // eslint-disable-next-line react-hooks/globals
  api = useCircuitHistory({ topicKey: topic, getStartingCircuit: starter });
  return null;
}

const settle = () => act(async () => { vi.advanceTimersByTime(RECORD_DEBOUNCE_MS + 10); });
const edit = async (fn: () => void) => {
  act(fn);
  await settle();
};
const ids = () => useSimulatorStore.getState().wires.map((w) => w.id);

describe('useCircuitHistory', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useSimulatorStore.setState({ components: [part('p1')] as never, wires: [], selectedWireId: null });
    starter = undefined;
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.useRealTimers();
  });

  const mount = async (topic = 't1') => {
    act(() => root.render(<Probe topic={topic} />));
    // Past the quiet window after the baseline, so edits count as edits.
    await act(async () => { vi.advanceTimersByTime(1000); });
  };

  it('undoes and redoes wire edits without recording the undo itself', async () => {
    await mount();
    await edit(() => useSimulatorStore.getState().addWire(wire('w1') as never));
    await edit(() => useSimulatorStore.getState().addWire(wire('w2') as never));
    expect(api.canUndo).toBe(true);
    expect(ids()).toEqual(['w1', 'w2']);
    act(() => { api.undo(); });
    expect(ids()).toEqual(['w1']);
    expect(api.canRedo).toBe(true);
    act(() => { api.undo(); });
    expect(ids()).toEqual([]);
    expect(api.canUndo).toBe(false);
    await settle();
    expect(api.canRedo).toBe(true);
    act(() => { api.redo(); });
    act(() => { api.redo(); });
    expect(ids()).toEqual(['w1', 'w2']);
  });

  it('records a burst of changes as one entry (a drag)', async () => {
    await mount();
    act(() => {
      for (let x = 1; x <= 5; x++) {
        useSimulatorStore.getState().updateComponent('p1', { x: 10 + x });
        vi.advanceTimersByTime(20);
      }
    });
    await settle();
    act(() => { api.undo(); });
    expect(useSimulatorStore.getState().components[0].x).toBe(10);
    expect(api.canUndo).toBe(false);
  });

  it('a new edit after an undo clears redo', async () => {
    await mount();
    await edit(() => useSimulatorStore.getState().addWire(wire('w1') as never));
    act(() => { api.undo(); });
    await edit(() => useSimulatorStore.getState().addWire(wire('w9') as never));
    expect(api.canRedo).toBe(false);
  });

  it('a new topic starts a new history', async () => {
    await mount('t1');
    await edit(() => useSimulatorStore.getState().addWire(wire('w1') as never));
    expect(api.canUndo).toBe(true);
    await mount('t2');
    expect(api.canUndo).toBe(false);
  });

  it('a bulk load (setWires) rebaselines instead of becoming an undo step', async () => {
    await mount();
    await edit(() => useSimulatorStore.getState().setWires([wire('w7') as never]));
    expect(api.canUndo).toBe(false);
  });

  it('leaves boards untouched', async () => {
    await mount();
    const boards = useSimulatorStore.getState().boards;
    await edit(() => useSimulatorStore.getState().addWire(wire('w1') as never));
    act(() => { api.undo(); });
    expect(useSimulatorStore.getState().boards).toBe(boards);
  });

  it('reset restores the starting circuit, keeps support wires, and can be undone', async () => {
    starter = () => {
      const s = useSimulatorStore.getState();
      return startingCircuitFor({ wires: [{ id: 'support' }] as never, steps: [{ learnerWires: ['mine'] }] as never }, 0, takeSnapshot(s));
    };
    useSimulatorStore.setState({ wires: [wire('support')] as never });
    await mount();
    await edit(() => useSimulatorStore.getState().addWire(wire('learner-1') as never));
    await edit(() => useSimulatorStore.getState().addWire(wire('mine') as never));
    expect(ids()).toEqual(['support', 'learner-1', 'mine']);
    act(() => { api.resetCircuit(); });
    expect(ids()).toEqual(['support']);
    act(() => { api.undo(); });
    expect(ids()).toEqual(['support', 'learner-1', 'mine']);
  });

  it('reset is unavailable without a starting circuit', async () => {
    await mount();
    expect(api.canReset).toBe(false);
    expect(api.resetCircuit()).toBe(false);
  });

  it('Ctrl+Z and Ctrl+Y act on the canvas, but not inside text fields', async () => {
    await mount();
    await edit(() => useSimulatorStore.getState().addWire(wire('w1') as never));
    const input = document.createElement('input');
    document.body.appendChild(input);
    act(() => { input.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true })); });
    expect(ids()).toEqual(['w1']);
    act(() => { document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true })); });
    expect(ids()).toEqual([]);
    act(() => { document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'y', ctrlKey: true, bubbles: true })); });
    expect(ids()).toEqual(['w1']);
    act(() => { document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, shiftKey: true, bubbles: true })); });
    expect(ids()).toEqual(['w1']);
    input.remove();
  });
});
