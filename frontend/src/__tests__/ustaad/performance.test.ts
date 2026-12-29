// Task 17.3: while the learner drags a part or a wire, the tutor must not be told to re-render.
//  - the simulator may change many times per second (positions), but the validator is debounced, and
//    subscribers hear of a change only when the validation result itself changes
//  - the netlist is memoised by the identity of wires, components and boards
//  - the tutor panel reads the simulator through narrow selectors (not whole arrays)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ValidationResult } from '../../ustaad/core/circuitValidator';
import { initialLessonState } from '../../ustaad/core/lessonMachine';
import { getLesson } from '../../ustaad/lessons';
import { CIRCUIT_DEBOUNCE_MS, createLiveCircuit } from '../../ustaad/services/liveCircuit';

const lesson = getLesson('l2')!;
const result = (statuses: ('satisfied' | 'missing')[]): ValidationResult =>
  ({
    complete: statuses.every((s) => s === 'satisfied'),
    connections: statuses.map((status, i) => ({ id: `c${i}`, status, label: '' })),
    mistakes: [],
  }) as unknown as ValidationResult;

function harness(validate: () => ValidationResult) {
  let now = 0;
  const timers: { fn: () => void; at: number }[] = [];
  let simCb: () => void = () => {};
  let validations = 0;
  const live = createLiveCircuit({
    session: {
      getSnapshot: () => ({ lesson, step: 1, status: 'ready' as const, machine: initialLessonState }),
      subscribe: () => () => {},
      dispatch: () => {},
    },
    subscribeSimulator: (cb) => {
      simCb = cb;
      return () => {};
    },
    validate: () => {
      validations++;
      return validate();
    },
    now: () => now,
    setTimer: (fn, ms) => {
      const t = { fn, at: now + ms };
      timers.push(t);
      return t;
    },
    clearTimer: (h) => {
      const i = timers.indexOf(h as (typeof timers)[number]);
      if (i >= 0) timers.splice(i, 1);
    },
  });
  return {
    live,
    drag: (frames: number, gapMs: number) => {
      for (let i = 0; i < frames; i++) {
        now += gapMs;
        for (const t of [...timers]) if (t.at <= now) { timers.splice(timers.indexOf(t), 1); t.fn(); }
        simCb();
      }
    },
    settle: () => {
      now += CIRCUIT_DEBOUNCE_MS + 1;
      for (const t of [...timers]) if (t.at <= now) { timers.splice(timers.indexOf(t), 1); t.fn(); }
    },
    validations: () => validations,
  };
}

describe('dragging does not re-render subscribers', () => {
  it('validates once per quiet period, not once per mouse move', () => {
    const h = harness(() => result(['satisfied', 'missing', 'missing']));
    h.live.start();
    h.settle();
    const base = h.validations();
    h.drag(120, 8); // two seconds of drag at about 120 Hz: never quiet for 120 ms
    expect(h.validations() - base).toBe(0);
    h.settle();
    expect(h.validations() - base).toBe(1);
  });

  it('notifies subscribers only when the result changes', () => {
    let current = result(['satisfied', 'missing', 'missing']);
    const h = harness(() => current);
    let notified = 0;
    h.live.subscribe(() => notified++);
    h.live.start();
    h.settle();
    expect(notified).toBe(1); // the first result
    for (let i = 0; i < 20; i++) {
      h.drag(5, 8);
      h.settle(); // the same circuit after every drag
    }
    expect(notified).toBe(1);
    current = result(['satisfied', 'satisfied', 'missing']); // a wire was really added
    h.drag(2, 8);
    h.settle();
    expect(notified).toBe(2);
  });
});

describe('structure that keeps the tutor cheap', () => {
  const src = (p: string) => readFileSync(join(__dirname, '..', '..', p), 'utf8');
  it('memoises the netlist by wires, components, boards and board map identity', () => {
    const s = src('ustaad/services/netAdapter.ts');
    expect(s).toMatch(/memo\.wires === s\.wires/);
    expect(s).toMatch(/memo\.components === s\.components/);
    expect(s).toMatch(/memo\.boards === s\.boards/);
  });
  it('the tutor panel selects single values from the simulator, never the wires or components arrays', () => {
    const tutor = src('ustaad/components/Tutor/TutorPanel.tsx');
    const picks = [...tutor.matchAll(/useSimulatorStore\(\s*\(s\)\s*=>\s*([^)]*)\)/g)].map((m) => m[1].trim());
    expect(picks.length).toBeGreaterThan(0);
    for (const p of picks) expect(p, p).not.toMatch(/s\.(wires|components|boards)\s*$/);
  });
  it('the editor chunk is preloaded on pointer, focus and touch intent from the dashboard', () => {
    const hero = src('ustaad/components/Dashboard/Hero.tsx');
    const editorLinks = src('ustaad/components/Dashboard/editorLinks.ts');
    expect(editorLinks).toMatch(/export function preloadEditor/);
    expect(editorLinks).toContain("import('../../../pages/EditorPage')");
    expect(hero).toContain("from './editorLinks'");
    expect(hero).toContain('onFocus={preloadEditor}');
    expect(hero).toMatch(/onPointerEnter=\{preloadEditor\}/);
    expect(hero).toMatch(/onTouchStart=\{preloadEditor\}/);
  });
});
