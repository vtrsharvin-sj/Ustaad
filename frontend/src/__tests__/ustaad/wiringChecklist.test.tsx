// @vitest-environment jsdom
// Task 9.9: the wiring checklist and mistake callouts for lesson l2 step 1, on the real simulator store, the real
// validator and the real lesson session. Statuses update when wires are added, each mistake kind is explained in
// one sentence, and "Check my circuit" announces its result without any AI call.
// Validates: Requirements 13.2, 13.5, 14.7, 23.5
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSimulatorStore } from '../../store/useSimulatorStore';

vi.mock('../../ustaad/services/lessonLauncher', () => ({
  loadLessonIntoWorkspace: async () => true,
  openLessonPicker: () => {},
}));

import { lessonSession } from '../../ustaad/services/lessonSession';
import { Checklist } from '../../ustaad/components/WiringGuide/Checklist';
import { getConnectionFocus, setConnectionFocus } from '../../ustaad/services/connectionFocus';
import { getLesson } from '../../ustaad/lessons';
import { setUstaadLanguage } from '../../ustaad/i18n/instance';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const UNO = 'arduino-uno';
const lesson = getLesson('l2')!;
let root: Root | null = null;
let host: HTMLDivElement;

const render = (node: React.ReactElement) => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(node));
};
async function waitFor(check: () => void, timeout = 1500) {
  const end = Date.now() + timeout;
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
const q = (id: string) => host.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const rowStates = () => [0, 1, 2].map((i) => q(`wf-row-${i}`)?.getAttribute('data-state'));
const wire = (id: string, a: [string, string], b: [string, string]) =>
  act(() => {
    useSimulatorStore.getState().addWire({
      id,
      start: { componentId: a[0], pinName: a[1], x: 0, y: 0 },
      end: { componentId: b[0], pinName: b[1], x: 0, y: 0 },
      waypoints: [],
      color: '#0f0',
    });
  });

function mountElement(id: string, names: string[]) {
  const el = document.createElement('div') as HTMLElement & { pinInfo?: unknown };
  el.id = id;
  el.pinInfo = names.map((name, i) => ({ name, x: 20 + i * 24, y: 30 }));
  document.body.appendChild(el);
}

beforeEach(async () => {
  await setUstaadLanguage('en-IN');
  document.body.innerHTML = '';
  mountElement(UNO, ['5V', 'GND.1', 'GND.2', '13', '9']);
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
  await lessonSession.start('l2', 1);
});
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  host?.remove();
  setConnectionFocus(null);
});

describe('Checklist on lesson l2 step 1', () => {
  it('lists the 3 connections with the first marked Next and readable pin names', async () => {
    render(<Checklist lesson={lesson} step={1} mode="guided" />);
    await waitFor(() => expect(rowStates()).toEqual(['next', 'todo', 'todo']));
    expect(q('wf-row-0')!.textContent).toMatch(/Arduino Uno 5V → Resistor terminal 1/);
    expect(q('wf-row-0')!.textContent).toMatch(/Next/);
    expect(q('wf-row-2')!.textContent).toMatch(/GND/);
    expect(q('circuit-progress')!.textContent).toMatch(/0\/3/);
    // An untouched circuit shows the checklist, not a wall of "not connected" callouts.
    expect(q('wiring-mistakes')).toBeNull();
  });

  it('updates the statuses as wires are added', async () => {
    render(<Checklist lesson={lesson} step={1} mode="practice" />);
    await waitFor(() => expect(rowStates()).toEqual(['next', 'todo', 'todo']));
    wire('w1', [UNO, '5V'], ['r1', '1']);
    await waitFor(() => expect(rowStates()).toEqual(['connected', 'next', 'todo']));
    expect(q('wf-row-0')!.textContent).toMatch(/Connected/);
    expect(q('circuit-progress')!.textContent).toMatch(/1\/3/);
    wire('w2', ['r1', '2'], ['led1', 'A']);
    await waitFor(() => expect(rowStates()).toEqual(['connected', 'connected', 'next']));
  });

  it('explains a reversed LED', async () => {
    render(<Checklist lesson={lesson} step={1} />);
    wire('w1', [UNO, '5V'], ['r1', '1']);
    wire('w2', ['r1', '2'], ['led1', 'C']);
    wire('w3', ['led1', 'A'], [UNO, 'GND.1']);
    await waitFor(() => expect(q('mistake-reversed')?.textContent).toMatch(/The LED is backwards: current must enter the longer leg \(A, the anode\)/));
  });

  it('names the pin that is wrong', async () => {
    render(<Checklist lesson={lesson} step={1} />);
    wire('w1', [UNO, '13'], ['r1', '1']);
    await waitFor(() => expect(q('mistake-wrongPin')?.textContent).toMatch(/connected to Arduino Uno pin 13, but this step needs Arduino Uno 5V/));
  });

  it('explains a short circuit', async () => {
    render(<Checklist lesson={lesson} step={1} />);
    wire('w1', [UNO, '5V'], [UNO, 'GND.1']);
    await waitFor(() => expect(q('mistake-short')?.textContent).toMatch(/5V is connected directly to GND\. This would short the power supply, so remove that wire/));
  });

  it('says which part is not connected once wiring has started', async () => {
    render(<Checklist lesson={lesson} step={1} />);
    wire('w1', [UNO, '5V'], ['r1', '1']);
    await waitFor(() => expect(q('mistake-disconnected')?.textContent).toMatch(/The LED is not connected to anything yet/));
  });

  it('Check my circuit reports the result in the live region and in the panel', async () => {
    render(<Checklist lesson={lesson} step={1} />);
    wire('w1', [UNO, '5V'], ['r1', '1']);
    await waitFor(() => expect(rowStates()[0]).toBe('connected'));
    await act(async () => {
      q('check-circuit')!.click();
    });
    expect(q('check-result')!.textContent).toMatch(/1 of 3 connections are correct/);
    const live = q('wf-live')!;
    expect(live.getAttribute('aria-live')).toBe('polite');
    expect(live.textContent).toMatch(/1 of 3 connections are correct/);
  });

  it('announces a change once, after the debounce, and never on first render', async () => {
    render(<Checklist lesson={lesson} step={1} />);
    await waitFor(() => expect(rowStates()[0]).toBe('next'));
    expect(q('wf-live')!.textContent).toBe('');
    wire('w1', [UNO, '13'], ['r1', '1']);
    await waitFor(() => expect(q('mistake-wrongPin')).not.toBeNull());
    await waitFor(() => expect(q('wf-live')!.textContent).toMatch(/pin 13/), 2500);
  });

  it('Challenge mode shows only the count until Check my circuit', async () => {
    render(<Checklist lesson={lesson} step={1} mode="challenge" />);
    await waitFor(() => expect(q('circuit-progress')?.textContent).toMatch(/0\/3/));
    expect(q('wf-row-0')).toBeNull();
    wire('w1', [UNO, '13'], ['r1', '1']);
    await waitFor(() => expect(q('circuit-progress')?.textContent).toMatch(/0\/3/));
    expect(q('wiring-mistakes')).toBeNull();
    await act(async () => {
      q('check-circuit')!.click();
    });
    expect(q('wf-row-0')).not.toBeNull();
    expect(q('mistake-wrongPin')).not.toBeNull();
  });

  it('clicking a row focuses that connection for the overlay', async () => {
    render(<Checklist lesson={lesson} step={1} />);
    await waitFor(() => expect(q('wf-row-1')).not.toBeNull());
    act(() => {
      q('wf-row-1')!.querySelector('button')!.click();
    });
    expect(getConnectionFocus()).toMatchObject({ lessonId: 'l2', step: 1 });
    expect(getConnectionFocus()!.connectionId).toBe('l2-s1-c2');
  });

  it('localizes the mistake text and keeps pin names unchanged (Hindi)', async () => {
    await setUstaadLanguage('hi-IN');
    render(<Checklist lesson={lesson} step={1} />);
    wire('w1', [UNO, '5V'], [UNO, 'GND.1']);
    await waitFor(() => expect(q('mistake-short')?.textContent).toMatch(/5V .*GND/));
    expect(q('mistake-short')!.textContent).not.toMatch(/directly/);
  });
});
