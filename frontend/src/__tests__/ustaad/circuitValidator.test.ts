import { describe, it, expect, afterEach } from 'vitest';
import { validateCircuit, type OrientedCircuitSpec } from '../../ustaad/core/circuitValidator';
import { netsFromWires, netsFromSnapshot, netsFromSimulator } from '../../ustaad/services/netAdapter';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import type { PinGroup } from '../../ustaad/core/types';

const UNO = 'arduino-uno';
const grp = (label: string, ...refs: Array<[string, string]>): PinGroup => ({
  label,
  anyOf: refs.map(([componentId, pin]) => ({ componentId, pin })),
});
const GND = grp('GND', [UNO, 'GND.1'], [UNO, 'GND.2'], [UNO, 'GND.3']);
const GND_TIE = [`${UNO}:GND.1`, `${UNO}:GND.2`, `${UNO}:GND.3`];

// Lesson l2: 5V -> resistor -> LED anode, LED cathode -> GND.
const L2: OrientedCircuitSpec = {
  required: [
    { id: 'c1', a: grp('5V', [UNO, '5V']), b: grp('R1 pin 1', ['r1', '1'], ['r1', '2']), why: 'wiring.why.power' },
    { id: 'c2', a: grp('R1 pin 2', ['r1', '2'], ['r1', '1']), b: grp('LED anode', ['led1', 'A']), why: 'wiring.why.anode' },
    { id: 'c3', a: grp('LED cathode', ['led1', 'C']), b: GND, why: 'wiring.why.cathode' },
  ],
  polarized: [{ componentId: 'led1', anode: 'A', cathode: 'C', towardSupply: 'anode' }],
  seriesResistorFor: ['led1'],
  requiredComponents: ['r1', 'led1'],
  orientations: [{ componentId: 'r1', swap: [['1', '2']] }],
};

type W = [string, string, string, string];
const wire = ([sc, sp, ec, ep]: W) => ({
  start: { componentId: sc, pinName: sp },
  end: { componentId: ec, pinName: ep },
});
const check = (wires: W[]) => validateCircuit(netsFromWires(wires.map(wire), [GND_TIE]), L2, { boardIds: [UNO] });
const GOOD: W[] = [
  [UNO, '5V', 'r1', '1'],
  ['r1', '2', 'led1', 'A'],
  ['led1', 'C', UNO, 'GND.1'],
];

describe('validateCircuit with a pure net map (lesson l2)', () => {
  it('reports the correct circuit complete', () => {
    const r = check(GOOD);
    expect(r.connections.map((c) => c.status)).toEqual(['satisfied', 'satisfied', 'satisfied']);
    expect(r.mistakes).toEqual([]);
    expect(r.complete).toBe(true);
  });

  it('accepts any ground pin and a flipped resistor, in any wire order and direction', () => {
    const r = check([
      [UNO, 'GND.2', 'led1', 'C'],
      ['led1', 'A', 'r1', '1'],
      ['r1', '2', UNO, '5V'],
    ]);
    expect(r.complete).toBe(true);
  });

  it('reports missing connections without calling an incomplete circuit complete', () => {
    const r = check(GOOD.slice(0, 2));
    expect(r.connections.map((c) => c.status)).toEqual(['satisfied', 'satisfied', 'missing']);
    expect(r.complete).toBe(false);
  });

  it('reports an empty circuit as disconnected, not complete', () => {
    const r = check([]);
    expect(r.complete).toBe(false);
    expect(r.mistakes.filter((m) => m.kind === 'disconnected').map((m) => m.componentId)).toEqual(['r1', 'led1']);
  });

  it('detects reversed polarity once per LED', () => {
    const r = check([
      [UNO, '5V', 'r1', '1'],
      ['r1', '2', 'led1', 'C'],
      ['led1', 'A', UNO, 'GND.1'],
    ]);
    expect(r.complete).toBe(false);
    expect(r.mistakes.filter((m) => m.kind === 'reversed')).toHaveLength(1);
    expect(r.mistakes[0]).toMatchObject({ kind: 'reversed', componentId: 'led1' });
  });

  it('detects a missing series resistor', () => {
    const r = check([
      [UNO, '5V', 'led1', 'A'],
      ['led1', 'C', UNO, 'GND.1'],
    ]);
    expect(r.complete).toBe(false);
    expect(r.mistakes.some((m) => m.kind === 'missingResistor' && m.componentId === 'led1')).toBe(true);
  });

  it('detects a wrong pin and names the expected one', () => {
    const r = check([
      [UNO, '3V3', 'r1', '1'],
      ['r1', '2', 'led1', 'A'],
      ['led1', 'C', UNO, 'GND.1'],
    ]);
    expect(r.complete).toBe(false);
    expect(r.mistakes).toContainEqual(
      expect.objectContaining({ kind: 'wrongPin', componentId: 'r1', expected: '5V', actual: '3V3' }),
    );
  });

  it('detects a wrong pin on the ground side', () => {
    const r = check([
      [UNO, '5V', 'r1', '1'],
      ['r1', '2', 'led1', 'A'],
      ['led1', 'C', UNO, '7'],
    ]);
    expect(r.mistakes).toContainEqual(
      expect.objectContaining({ kind: 'wrongPin', componentId: 'led1', expected: 'GND', actual: '7' }),
    );
  });

  it('detects a short between 5V and GND', () => {
    const r = check([...GOOD, [UNO, '5V', UNO, 'GND.2']]);
    expect(r.complete).toBe(false);
    expect(r.mistakes.some((m) => m.kind === 'short')).toBe(true);
  });

  it('detects a component with no connection', () => {
    // The resistor is wired to 5V only; the LED is wired to GND only. Remove the resistor entirely.
    const r = check([[UNO, '5V', 'led1', 'A'], ['led1', 'C', UNO, 'GND.1']]);
    expect(r.mistakes).toContainEqual(expect.objectContaining({ kind: 'disconnected', componentId: 'r1' }));
    expect(r.complete).toBe(false);
  });

  it('gives the same result for any wire order and drawing direction', () => {
    const a = check(GOOD);
    const b = check([...GOOD].reverse().map(([sc, sp, ec, ep]) => [ec, ep, sc, sp] as W));
    expect(b).toEqual(a);
  });
});

// ---- Real adapter: Velxio's buildNetlist over simulator-shaped data ----
const comp = (id: string, metadataId: string) => ({ id, metadataId, x: 0, y: 0, properties: {} as Record<string, unknown> });
const sw = (id: string, a: [string, string], b: [string, string]) => ({
  id,
  start: { componentId: a[0], pinName: a[1], x: 0, y: 0 },
  end: { componentId: b[0], pinName: b[1], x: 0, y: 0 },
  waypoints: [],
  color: '#fff',
});
const boards = [{ id: UNO, boardKind: 'arduino-uno' as const }];
const parts = [comp('r1', 'resistor'), comp('led1', 'led'), comp('bb1', 'breadboard')];

describe('netAdapter over the real Velxio netlist', () => {
  const saved = useSimulatorStore.getState();
  afterEach(() => useSimulatorStore.setState({ components: saved.components, wires: saved.wires, boards: saved.boards }));

  it('validates the solved l2 circuit as complete and a broken one as incomplete', () => {
    const good = [
      sw('w1', [UNO, '5V'], ['r1', '1']),
      sw('w2', ['r1', '2'], ['led1', 'A']),
      sw('w3', ['led1', 'C'], [UNO, 'GND.1']),
    ];
    const nets = netsFromSnapshot({ components: parts, wires: good as never, boards });
    const r = validateCircuit(nets, L2, { boardIds: [UNO] });
    expect(r.mistakes).toEqual([]);
    expect(r.complete).toBe(true);

    const bad = [good[0], good[1], sw('w3', ['led1', 'C'], [UNO, '7'])];
    const rb = validateCircuit(netsFromSnapshot({ components: parts, wires: bad as never, boards }), L2, { boardIds: [UNO] });
    expect(rb.complete).toBe(false);
    expect(rb.connections[2].status).toBe('missing');
  });

  it('resolves a hop through a breadboard column', () => {
    // LED anode and the resistor share breadboard column 5 (top bank, rows a and b).
    const wires = [
      sw('w1', [UNO, '5V'], ['r1', '1']),
      sw('w2', ['r1', '2'], ['bb1', '5t.a']),
      sw('w3', ['bb1', '5t.b'], ['led1', 'A']),
      sw('w4', ['led1', 'C'], [UNO, 'GND.2']),
    ];
    const nets = netsFromSnapshot({ components: parts, wires: wires as never, boards });
    const r = validateCircuit(nets, L2, { boardIds: [UNO], breadboardIds: ['bb1'] });
    expect(r.mistakes).toEqual([]);
    expect(r.complete).toBe(true);
  });

  it('reads the live simulator store and memoises by identity', () => {
    const wires = [
      sw('w1', [UNO, '5V'], ['r1', '1']),
      sw('w2', ['r1', '2'], ['led1', 'A']),
      sw('w3', ['led1', 'C'], [UNO, 'GND.1']),
    ];
    useSimulatorStore.setState({ components: parts as never, wires: wires as never, boards: boards as never });
    const n1 = netsFromSimulator();
    expect(netsFromSimulator()).toBe(n1);
    expect(validateCircuit(n1, L2, { boardIds: [UNO] }).complete).toBe(true);
  });
});

