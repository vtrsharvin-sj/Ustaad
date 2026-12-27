import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LESSONS } from '../../ustaad/lessons';
import {
  circuitLessonIds,
  classifyWires,
  getStepCircuit,
  learnerWiresOf,
  solvedFor,
  starterFor,
  stepWithCircuit,
} from '../../ustaad/lessons/circuits';
import { BOARD_5V, BOARD_GND, BOARD_PINS, PART_PINS } from '../../ustaad/lessons/pinTables';
import type { CircuitSpec, LessonV2, LessonWire, PinGroup } from '../../ustaad/core/types';

const wireStepIndexes = (l: LessonV2) => l.steps.map((s, i) => (s.type === 'wire' ? i : -1)).filter((i) => i >= 0);

/** Board alias: lessons wire to 'arduino-uno' on Nano/Mega lessons; loadExample remaps it to the live board. */
const norm = (l: LessonV2, id: string) => (id === 'arduino-uno' ? l.board : id);

/** Small union-find over wires, board-internal ground/5V ties and button leg ties. Data sanity only; the full netlist validator is separate. */
function nets(l: LessonV2, wires: LessonWire[]) {
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    if (!parent.has(x)) parent.set(x, x);
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r)!;
    parent.set(x, r);
    return r;
  };
  const union = (a: string, b: string) => parent.set(find(a), find(b));
  const key = (c: string, p: string) => `${norm(l, c)}:${p}`;
  for (const w of wires) union(key(w.start.componentId, w.start.pinName), key(w.end.componentId, w.end.pinName));
  for (const group of [BOARD_GND[l.board], BOARD_5V[l.board]]) {
    for (const p of group.slice(1)) union(key(l.board, group[0]), key(l.board, p));
  }
  for (const c of l.components) {
    if (c.type === 'wokwi-pushbutton') {
      union(key(c.id, '1.l'), key(c.id, '1.r'));
      union(key(c.id, '2.l'), key(c.id, '2.r'));
    }
  }
  return (c: string, p: string) => find(key(c, p));
}

function satisfied(l: LessonV2, wires: LessonWire[], spec: CircuitSpec): boolean {
  const net = nets(l, wires);
  // Try every on/off combination of the orientation swaps.
  const n = spec.orientations?.length ?? 0;
  for (let mask = 0; mask < 1 << n; mask++) {
    const rename = (ref: { componentId: string; pin: string }) => {
      let pin = ref.pin;
      (spec.orientations ?? []).forEach((o, i) => {
        if (o.componentId !== ref.componentId || !(mask & (1 << i))) return;
        for (const [a, b] of o.swap) pin = pin === a ? b : pin === b ? a : pin;
      });
      return net(ref.componentId, pin);
    };
    const hit = (g: PinGroup) => new Set(g.anyOf.map(rename));
    if (spec.required.every((r) => [...hit(r.a)].some((x) => hit(r.b).has(x)))) return true;
  }
  return false;
}

describe('circuit data: wire-step specs', () => {
  const lessons = LESSONS.filter((l) => wireStepIndexes(l).length > 0);

  it('every lesson with a wire step has a circuit for each of its wire steps', () => {
    for (const l of lessons) {
      for (const i of wireStepIndexes(l)) expect(getStepCircuit(l.id, i), `${l.id} step ${i}`).toBeDefined();
    }
    // and nothing is defined for a step that is not a wire step
    for (const id of circuitLessonIds()) {
      const l = LESSONS.find((x) => x.id === id)!;
      expect(wireStepIndexes(l).length, id).toBeGreaterThan(0);
    }
    expect(lessons.length).toBe(circuitLessonIds().length);
  });

  it('every wire step has an authored 3-level hint, a solution and a mode', () => {
    for (const l of lessons) {
      for (const i of wireStepIndexes(l)) {
        const s = stepWithCircuit(l, i);
        expect(s.hints, `${l.id}:${i}`).toHaveLength(3);
        s.hints!.forEach((h) => expect(h.length).toBeGreaterThan(10));
        expect(s.solution!.length).toBeGreaterThan(10);
        expect(['build', 'inspect']).toContain(s.wireMode);
        expect(s.circuit).toBeDefined();
      }
    }
  });

  it('required connections only reference pins that exist on the board and parts', () => {
    for (const l of lessons) {
      const types = new Map(l.components.map((c) => [c.id, c.type]));
      for (const i of wireStepIndexes(l)) {
        const c = getStepCircuit(l.id, i)!;
        for (const comp of c.spec.requiredComponents) {
          expect(comp === l.board || types.has(comp), `${l.id} requires unknown component ${comp}`).toBe(true);
        }
        for (const r of c.spec.required) {
          for (const g of [r.a, r.b]) {
            expect(g.anyOf.length, `${r.id} empty group ${g.label}`).toBeGreaterThan(0);
            for (const ref of g.anyOf) {
              const pins = ref.componentId === l.board ? BOARD_PINS[l.board] : PART_PINS[types.get(ref.componentId) ?? ''];
              expect(pins, `${r.id}: ${ref.componentId}`).toBeDefined();
              expect(pins, `${r.id}: ${ref.componentId}.${ref.pin} not a pin`).toContain(ref.pin);
            }
          }
        }
        for (const p of c.spec.polarized) expect(types.get(p.componentId)).toBe('wokwi-led');
        for (const id of c.spec.seriesResistorFor) expect(types.get(id)).toBe('wokwi-led');
      }
    }
  });

  it("the lesson's solved wiring satisfies every wire-step spec, and removing a wire breaks it", () => {
    for (const l of lessons) {
      for (const i of wireStepIndexes(l)) {
        const c = getStepCircuit(l.id, i)!;
        const solved = solvedFor(l, i);
        if (c.spec.required.length === 0) continue;
        expect(satisfied(l, solved.wires, c.spec), `${l.id} step ${i} solved circuit`).toBe(true);
        expect(satisfied(l, solved.wires.slice(1), c.spec), `${l.id} step ${i} minus one wire`).toBe(false);
        expect(satisfied(l, starterFor(l, i).wires, c.spec), `${l.id} step ${i} starter`).toBe(c.mode === 'inspect');
      }
    }
  });

  it('a resistor or button written the other way round still satisfies the spec', () => {
    const l = LESSONS.find((x) => x.id === 'l2')!;
    const flipped = solvedFor(l, 1).wires.map((w) => ({
      ...w,
      start: w.start.componentId === 'r1' ? { ...w.start, pinName: w.start.pinName === '1' ? '2' : '1' } : w.start,
      end: w.end.componentId === 'r1' ? { ...w.end, pinName: w.end.pinName === '1' ? '2' : '1' } : w.end,
    }));
    expect(satisfied(l, flipped, getStepCircuit('l2', 1)!.spec)).toBe(true);
  });

  it('inspect steps cover every lesson wire exactly once', () => {
    for (const l of lessons) {
      for (const i of wireStepIndexes(l)) {
        const c = getStepCircuit(l.id, i)!;
        if (c.mode === 'inspect' && l.wires.length) expect(c.spec.required.length, `${l.id}`).toBe(l.wires.length);
      }
    }
  });
});

describe('circuit data: learner and support wires', () => {
  it('every lesson wire is classified exactly once; learner wires are new, uniquely named and only in build steps', () => {
    for (const l of LESSONS) {
      const { learner, support } = classifyWires(l);
      const ids = l.wires.map((w) => w.id);
      expect(new Set(ids).size, `${l.id} duplicate wire ids`).toBe(ids.length);
      const learnerIds = learner.map((w) => w.id);
      expect(new Set(learnerIds).size, `${l.id} duplicate learner ids`).toBe(learnerIds.length);
      for (const id of ids) {
        const inLearner = learnerIds.includes(id);
        const inSupport = support.some((w) => w.id === id);
        expect(Number(inLearner) + Number(inSupport), `${l.id} wire ${id}`).toBe(1);
      }
      for (const i of wireStepIndexes(l)) {
        const c = getStepCircuit(l.id, i)!;
        if (c.mode === 'inspect') expect(c.learnerWires).toHaveLength(0);
        else expect(c.learnerWires.length).toBe(c.spec.required.length);
      }
    }
  });

  it('starterFor keeps support wires and removes only the step learner wires', () => {
    const l12 = LESSONS.find((x) => x.id === 'l12')!;
    expect(starterFor(l12, 1).wires).toEqual([]);
    expect(starterFor(l12, 2).wires).toEqual(learnerWiresOf(l12, 1));
    const l29 = LESSONS.find((x) => x.id === 'l29')!;
    expect(starterFor(l29, 2).wires).toEqual(l29.wires); // pre-wired: all Support
    const l42 = LESSONS.find((x) => x.id === 'l42')!;
    expect(starterFor(l42, 0).wires).toEqual([]);
    expect(solvedFor(l42, 0).wires).toHaveLength(7);
  });
});

describe('circuit data: lesson data and pin tables', () => {
  it('stepWithCircuit leaves the v1 step fields untouched', () => {
    for (const l of LESSONS) {
      for (const i of wireStepIndexes(l)) {
        const s = stepWithCircuit(l, i);
        expect(s.heading).toBe(l.steps[i].heading);
        expect(s.content).toBe(l.steps[i].content);
        expect(s.type).toBe('wire');
      }
    }
  });

  it('pin tables match the wokwi element sources', () => {
    const dir = join(process.cwd(), 'node_modules/@wokwi/elements/dist/esm');
    const names = (file: string) => {
      const src = readFileSync(join(dir, file), 'utf8');
      return new Set([...src.matchAll(/name:\s*["']([^"']+)["']/g)].map((m) => m[1]));
    };
    const board: Record<string, string> = { 'arduino-uno': 'arduino-uno', 'arduino-nano': 'arduino-nano', 'arduino-mega': 'arduino-mega' };
    for (const [kind, file] of Object.entries(board)) {
      const real = names(`${file}-element.js`);
      for (const p of BOARD_PINS[kind]) expect(real.has(p), `${kind} ${p}`).toBe(true);
    }
    const parts: Record<string, string> = {
      'wokwi-led': 'led', 'wokwi-resistor': 'resistor', 'wokwi-pushbutton': 'pushbutton', 'wokwi-buzzer': 'buzzer',
      'wokwi-potentiometer': 'potentiometer', 'wokwi-rgb-led': 'rgb-led', 'wokwi-servo': 'servo',
      'wokwi-ntc-temperature-sensor': 'ntc-temperature-sensor', 'wokwi-photoresistor-sensor': 'photoresistor-sensor',
      'wokwi-hc-sr04': 'hc-sr04', 'wokwi-pir-motion-sensor': 'pir-motion-sensor', 'wokwi-dht22': 'dht22',
    };
    for (const [type, file] of Object.entries(parts)) {
      const real = names(`${file}-element.js`);
      expect([...real].sort(), type).toEqual([...PART_PINS[type]].sort());
    }
    const esp = readFileSync(join(process.cwd(), 'src/components/velxio-components/Esp32Element.ts'), 'utf8');
    const espNames = new Set([...esp.matchAll(/name:\s*'([^']+)'/g)].map((m) => m[1]));
    for (const p of [...BOARD_GND.esp32, '2', '4']) expect(espNames.has(p), `esp32 ${p}`).toBe(true);
  });

  it('prints the topics table (wire steps and required connections)', () => {
    const rows: string[] = ['topic | board | wire steps (index:mode:#connections)'];
    for (const l of LESSONS) {
      const idx = wireStepIndexes(l);
      rows.push(
        `${l.id.padEnd(4)} | ${l.board.padEnd(12)} | ${
          idx.length
            ? idx.map((i) => `${i}:${getStepCircuit(l.id, i)!.mode}:${getStepCircuit(l.id, i)!.spec.required.length}`).join(', ')
            : `N/A (no wire step${l.wires.length ? `; ${l.wires.length} Support wires` : ''})`
        }`,
      );
    }
    console.log(rows.join('\n'));
    expect(rows.length).toBe(51);
  });
});
