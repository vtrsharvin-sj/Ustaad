// @vitest-environment jsdom
// Task 9.14: the three wiring difficulties on lesson l2 step 1 (and l10, a Module assessment), on the real simulator
// store, validator, lesson session and hint session.
//  - Checklist: full in Guided and Practice, count only in Challenge until Check my circuit
//  - Hints: unlimited in Guided, 3 in Practice, none in Challenge until checked
//  - Switching mode never changes the learner's wires or parts, and keeps the hint level
//  - Module assessment topics are fixed to Challenge
// Validates: Requirements 13.12, 13.13, 13.14, 13.15, 13.16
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
import { DifficultySelect } from '../../ustaad/components/WiringGuide/DifficultySelect';
import { HintCard } from '../../ustaad/components/Tutor/HintCard';
import { hintSession } from '../../ustaad/services/hintSession';
import { resetWiringGuidance, setOverride } from '../../ustaad/services/wiringGuidance';
import { loadPrefs, updatePrefs } from '../../ustaad/services/storage/prefs';
import { getLesson } from '../../ustaad/lessons';
import { setUstaadLanguage } from '../../ustaad/i18n/instance';
import { clearHintHighlight } from '../../ustaad/services/hintHighlight';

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
const click = (el: Element | null) => act(async () => { (el as HTMLElement).click(); });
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
const radio = (name: string) => [...host.querySelectorAll<HTMLButtonElement>('[role="radio"]')].find((b) => b.textContent === name)!;

beforeEach(async () => {
  await setUstaadLanguage('en-IN');
  localStorage.clear();
  sessionStorage.clear();
  resetWiringGuidance();
  hintSession.reset();
  clearHintHighlight();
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
});

describe('Checklist per difficulty', () => {
  it('Guided and Practice list every connection', async () => {
    for (const mode of ['guided', 'practice'] as const) {
      render(<Checklist lesson={lesson} step={1} mode={mode} />);
      await waitFor(() => expect(q('wf-row-2')).not.toBeNull());
      expect(q('circuit-progress')).not.toBeNull();
      act(() => root!.unmount());
      host.remove();
    }
  });

  it('Challenge shows only the count, with no mistake detail, until Check my circuit', async () => {
    render(<Checklist lesson={lesson} step={1} mode="challenge" />);
    wire('w1', ['arduino-uno', '13'], ['r1', '1']);
    await waitFor(() => expect(q('circuit-progress')?.textContent).toMatch(/0\/3/));
    expect(q('wf-row-0')).toBeNull();
    expect(q('wiring-mistakes')).toBeNull();
    expect(host.textContent).not.toMatch(/pin 13/);

    await click(q('check-circuit'));
    expect(q('wf-row-0')).not.toBeNull();
    expect(q('mistake-wrongPin')?.textContent).toMatch(/pin 13/);
  });
});

describe('Hint limits', () => {
  const pressHint = async () => click(q('hint-button'));
  const mountHints = () => render(<HintCard lesson={lesson} step={1} />);

  it('Guided allows all three hints', async () => {
    mountHints();
    for (let i = 0; i < 3; i++) await pressHint();
    expect(hintSession.get('l2', 1).level).toBe(3);
  });

  it('Practice allows three hints and no more', async () => {
    updatePrefs({ wiringDifficulty: 'practice' });
    mountHints();
    for (let i = 0; i < 3; i++) await pressHint();
    expect(hintSession.get('l2', 1).level).toBe(3);
    expect(q('hint-button')).toBeNull();
    expect(q('show-solution')).not.toBeNull();
  });

  it('Challenge turns hints off until the circuit is checked', async () => {
    setOverride('l2', 'challenge');
    mountHints();
    expect(q('hint-button')?.hasAttribute('disabled')).toBe(true);
    expect(q('hint-off')?.textContent).toBe('Hints are off in Challenge mode until you check your circuit');
    // The session refuses too, whatever the button does.
    hintSession.request(lesson, 1);
    expect(hintSession.get('l2', 1).level).toBe(0);

    render(<Checklist lesson={lesson} step={1} />);
    await click(q('check-circuit'));
    expect(hintSession.request(lesson, 1).level).toBe(1);
  });
});

describe('DifficultySelect', () => {
  it('switching modes leaves wires, parts and the hint level untouched', async () => {
    render(
      <>
        <DifficultySelect lesson={lesson} step={1} />
        <HintCard lesson={lesson} step={1} />
      </>,
    );
    wire('w1', [UNO, '5V'], ['r1', '1']);
    await click(q('hint-button'));
    expect(hintSession.get('l2', 1).level).toBe(1);
    const before = useSimulatorStore.getState();
    const { wires, components, boards } = before;

    for (const name of ['Practice', 'Challenge', 'Guided']) {
      await click(radio(name));
      expect(radio(name).getAttribute('aria-checked')).toBe('true');
    }
    const after = useSimulatorStore.getState();
    expect(after.wires).toBe(wires);
    expect(after.components).toBe(components);
    expect(after.boards).toBe(boards);
    expect(hintSession.get('l2', 1).level).toBe(1);
    expect(q('hint-1')).not.toBeNull();
  });

  it('describes the selected mode and can save it as the default', async () => {
    render(<DifficultySelect lesson={lesson} step={1} />);
    expect(q('difficulty-default')).toBeNull();
    await click(radio('Practice'));
    expect(q('difficulty-desc')?.textContent).toMatch(/does not point at pins/);
    await click(q('difficulty-default'));
    expect(loadPrefs().wiringDifficulty).toBe('practice');
    expect(q('difficulty-default')).toBeNull();
  });

  it('is fixed to Challenge on a Module assessment topic and says so', () => {
    const l10 = getLesson('l10')!;
    expect(l10.isChallenge).toBe(true);
    setOverride('l10', 'guided');
    render(<DifficultySelect lesson={l10} step={1} />);
    expect(q('difficulty-select')?.getAttribute('data-mode')).toBe('challenge');
    expect(q('difficulty-forced')?.textContent).toMatch(/Module assessment/);
    expect(radio('Guided').disabled).toBe(true);
    expect(radio('Practice').disabled).toBe(true);
    expect(radio('Challenge').disabled).toBe(false);
  });

  it('renders nothing on steps that are not built by the learner', () => {
    render(<DifficultySelect lesson={lesson} step={0} />);
    expect(q('difficulty-select')).toBeNull();
  });
});
