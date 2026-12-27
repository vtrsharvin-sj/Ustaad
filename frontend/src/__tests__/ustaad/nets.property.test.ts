// Feature: ustaad-learning-platform, Property 14: Nets match reference connectivity
// **Validates: Requirements 12.1, 12.2**
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { netsFromWires, netsFromSnapshot } from '../../ustaad/services/netAdapter';

const UNO = 'arduino-uno';
const GND_TIE = [`${UNO}:GND.1`, `${UNO}:GND.2`];
const boards = [{ id: UNO, boardKind: 'arduino-uno' as const }];

const PARTS = [
  { id: 'r1', metadataId: 'resistor', pins: ['1', '2'] },
  { id: 'r2', metadataId: 'resistor', pins: ['1', '2'] },
  { id: 'led1', metadataId: 'led', pins: ['A', 'C'] },
  { id: 'led2', metadataId: 'led', pins: ['A', 'C'] },
];
const components = PARTS.map((p) => ({ id: p.id, metadataId: p.metadataId, x: 0, y: 0, properties: {} as Record<string, unknown> }));
const ALL_PINS: [string, string][] = [
  ...['5V', 'GND.1', 'GND.2', '13', '12', '11'].map((p) => [UNO, p] as [string, string]),
  ...PARTS.flatMap((p) => p.pins.map((n) => [p.id, n] as [string, string])),
];

const arbWires = fc
  .array(fc.tuple(fc.constantFrom(...ALL_PINS), fc.constantFrom(...ALL_PINS)), { maxLength: 14 })
  .map((ws) => ws.filter(([a, b]) => a[0] !== b[0] || a[1] !== b[1]));

const key = (c: string, p: string) => `${c}:${p}`;

/** Reference: BFS over the undirected wire graph plus ground ties between wired pins. */
function referenceComponents(ws: [string, string][][] | [string, string][][], ties: string[][]) {
  const adj = new Map<string, Set<string>>();
  const link = (a: string, b: string) => {
    if (!adj.has(a)) adj.set(a, new Set());
    if (!adj.has(b)) adj.set(b, new Set());
    adj.get(a)!.add(b);
    adj.get(b)!.add(a);
  };
  for (const [a, b] of ws as unknown as [[string, string], [string, string]][]) link(key(...a), key(...b));
  for (const tie of ties) {
    const wired = tie.filter((k) => adj.has(k));
    for (let i = 1; i < wired.length; i++) link(wired[0], wired[i]);
  }
  const comp = new Map<string, number>();
  let n = 0;
  for (const start of adj.keys()) {
    if (comp.has(start)) continue;
    const queue = [start];
    comp.set(start, n);
    while (queue.length) {
      const cur = queue.shift()!;
      for (const nb of adj.get(cur)!) {
        if (!comp.has(nb)) {
          comp.set(nb, n);
          queue.push(nb);
        }
      }
    }
    n++;
  }
  return comp;
}

function assertMatches(nets: ReadonlyMap<string, string>, ref: Map<string, number>) {
  const pins = [...ref.keys()];
  // every wired pin is in exactly one net
  for (const p of pins) expect(nets.get(p)).toBeDefined();
  // same net <=> reference-connected
  for (let i = 0; i < pins.length; i++) {
    for (let j = i + 1; j < pins.length; j++) {
      expect(nets.get(pins[i]) === nets.get(pins[j])).toBe(ref.get(pins[i]) === ref.get(pins[j]));
    }
  }
}

describe('Property 14: Nets match reference connectivity', () => {
  it('netsFromWires partitions pins like BFS over the wire graph', () => {
    fc.assert(
      fc.property(arbWires, (ws) => {
        const wires = ws.map(([a, b]) => ({
          start: { componentId: a[0], pinName: a[1] },
          end: { componentId: b[0], pinName: b[1] },
        }));
        assertMatches(netsFromWires(wires, [GND_TIE]), referenceComponents(ws, [GND_TIE]));
      }),
      { numRuns: 200 },
    );
  });

  it("Velxio's real netlist builder agrees with BFS plus board GND ties", () => {
    fc.assert(
      fc.property(arbWires, (ws) => {
        const wires = ws.map(([a, b], i) => ({
          id: `w${i}`,
          start: { componentId: a[0], pinName: a[1], x: 0, y: 0 },
          end: { componentId: b[0], pinName: b[1], x: 0, y: 0 },
          waypoints: [],
          color: '#0f0',
        }));
        const nets = netsFromSnapshot({ components, wires: wires as never, boards });
        assertMatches(nets, referenceComponents(ws, [GND_TIE]));
      }),
      { numRuns: 200 },
    );
  });
});
