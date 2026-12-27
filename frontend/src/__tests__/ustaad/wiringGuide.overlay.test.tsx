// @vitest-environment jsdom
// Task 9.8: the overlay rings the first missing connection of lesson l2 step 1 and moves on when a wire is added,
// on the real simulator store, the real validator and the real lesson session.
// Validates: Requirements 13.3, 13.4, 13.13, 23.1, 23.3
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import { registerCanvasView } from '../../lib/canvasView';

vi.mock('../../ustaad/services/lessonLauncher', () => ({
  loadLessonIntoWorkspace: async () => true,
  openLessonPicker: () => {},
}));
import { lessonSession } from '../../ustaad/services/lessonSession';
import { WiringGuideOverlay } from '../../ustaad/components/WiringGuide/Overlay';
import { setHintHighlight, clearHintHighlight } from '../../ustaad/services/hintHighlight';
import { setUstaadLanguage } from '../../ustaad/i18n/instance';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
const render = (node: React.ReactElement) => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(node));
};
async function waitFor(check: () => void, opts: { timeout?: number } = {}) {
  const end = Date.now() + (opts.timeout ?? 1000);
  for (;;) {
    try {
      check();
      return;
    } catch (e) {
      if (Date.now() > end) throw e;
      await act(async () => {
        await new Promise((r) => setTimeout(r, 40));
      });
    }
  }
}
const cleanup = () => {
  act(() => root?.unmount());
  root = null;
};

const UNO = 'arduino-uno';
const pins = (names: string[]) => names.map((name, i) => ({ name, x: 20 + i * 24, y: 30 }));

function mountElement(id: string, names: string[]) {
  const el = document.createElement('div') as HTMLElement & { pinInfo?: unknown };
  el.id = id;
  el.pinInfo = pins(names);
  document.body.appendChild(el);
}

let unregister: () => void;
beforeEach(async () => {
  await setUstaadLanguage('en-IN');
  document.body.innerHTML = '';
  const canvas = document.createElement('div');
  canvas.className = 'canvas-content';
  canvas.getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 800, bottom: 500, width: 800, height: 500, toJSON() {} }) as DOMRect;
  const world = document.createElement('div');
  world.className = 'canvas-world';
  world.style.transform = 'translate(0px, 0px) scale(1)';
  canvas.appendChild(world);
  document.body.appendChild(canvas);
  unregister = registerCanvasView({ get: () => ({ zoom: 1, panX: 0, panY: 0 }), set: () => {}, element: () => canvas });
  mountElement(UNO, ['5V', 'GND.1', 'GND.2', '13']);
  mountElement('r1', ['1', '2']);
  mountElement('led1', ['A', 'C']);
  const comp = (id: string, metadataId: string, x: number) => ({ id, metadataId, x, y: 200, properties: {} });
  useSimulatorStore.setState({
    components: [comp('r1', 'resistor', 300), comp('led1', 'led', 500)] as never,
    wires: [],
    boards: [{ id: UNO, boardKind: 'arduino-uno', x: 20, y: 20, running: false, compiledProgram: null }] as never,
    activeBoardId: UNO,
    running: false,
    wireInProgress: null,
  });
});
afterEach(() => {
  cleanup();
  unregister();
  clearHintHighlight();
});

const rings = () => [...document.querySelectorAll('[data-wg-ring]')].map((r) => r.getAttribute('data-wg-ring'));

describe('WiringGuideOverlay on lesson l2 step 1', () => {
  it('rings the first missing connection, then the next one after a wire is added', async () => {
    await lessonSession.start('l2', 1);
    render(<WiringGuideOverlay mode="guided" />);
    await waitFor(() => expect(rings()).toEqual([`${UNO}:5V`, 'r1:1']), { timeout: 3000 });
    expect(document.querySelector('[data-testid="wg-path"]')).not.toBeNull();
    // Each ring has a labelled, focusable button and a label chip that names the pin.
    const btn = document.querySelector<HTMLButtonElement>(`[data-wg-btn="${UNO}:5V"]`)!;
    expect(btn.getAttribute('aria-label')).toMatch(/5V/);
    expect(document.querySelector(`[data-wg-chip="${UNO}:5V"]`)?.textContent).toMatch(/Arduino Uno 5V/);
    expect(document.querySelector(`[data-wg-chip="r1:1"]`)?.textContent).toMatch(/Resistor terminal 1/);

    act(() => {
      useSimulatorStore.getState().addWire({
        id: 'w1',
        start: { componentId: UNO, pinName: '5V', x: 0, y: 0 },
        end: { componentId: 'r1', pinName: '1', x: 0, y: 0 },
        waypoints: [],
        color: '#f00',
      } as never);
    });
    await waitFor(() => expect(rings()).toEqual(['r1:2', 'led1:A']), { timeout: 3000 });
  });

  it('rings the nearest ground pad, not the first one listed', async () => {
    await lessonSession.start('l2', 1);
    render(<WiringGuideOverlay mode="guided" />);
    await waitFor(() => expect(rings().length).toBe(2), { timeout: 3000 });
    act(() => {
      const add = useSimulatorStore.getState().addWire;
      add({ id: 'w1', start: { componentId: UNO, pinName: '5V', x: 0, y: 0 }, end: { componentId: 'r1', pinName: '1', x: 0, y: 0 }, waypoints: [], color: '#f00' } as never);
      add({ id: 'w2', start: { componentId: 'r1', pinName: '2', x: 0, y: 0 }, end: { componentId: 'led1', pinName: 'A', x: 0, y: 0 }, waypoints: [], color: '#f00' } as never);
    });
    await waitFor(() => expect(rings()).toContain('led1:C'), { timeout: 3000 });
    expect(rings().some((r) => r?.startsWith(`${UNO}:GND`))).toBe(true);
  });

  it('shows nothing in Practice mode until a hint 3 highlight exists, and then no path', async () => {
    await lessonSession.start('l2', 1);
    render(<WiringGuideOverlay mode="practice" />);
    await new Promise((r) => setTimeout(r, 300));
    expect(rings()).toEqual([]);
    act(() => {
      setHintHighlight({
        lessonId: 'l2',
        step: 1,
        target: { kind: 'pins', connectionId: 'x', a: [], b: [], preferred: [{ componentId: UNO, pin: '5V' }, { componentId: 'r1', pin: '1' }], label: 'x' },
      });
    });
    await waitFor(() => expect(rings()).toEqual([`${UNO}:5V`, 'r1:1']), { timeout: 3000 });
    expect(document.querySelector('[data-testid="wg-path"]')).toBeNull();
  });

  it('starts and finishes a wire from the keyboard buttons, through the store', async () => {
    await lessonSession.start('l2', 1);
    render(<WiringGuideOverlay mode="guided" />);
    await waitFor(() => expect(rings().length).toBe(2), { timeout: 3000 });
    const from = document.querySelector<HTMLButtonElement>(`[data-wg-btn="${UNO}:5V"]`)!;
    const to = document.querySelector<HTMLButtonElement>(`[data-wg-btn="r1:1"]`)!;
    act(() => from.click());
    expect(useSimulatorStore.getState().wireInProgress?.startEndpoint.pinName).toBe('5V');
    act(() => to.click());
    expect(useSimulatorStore.getState().wireInProgress).toBeNull();
    const wires = useSimulatorStore.getState().wires;
    expect(wires).toHaveLength(1);
    expect([wires[0].start.componentId, wires[0].end.componentId].sort()).toEqual([UNO, 'r1'].sort());
    await waitFor(() => expect(rings()).toEqual(['r1:2', 'led1:A']), { timeout: 3000 });
  });
});
