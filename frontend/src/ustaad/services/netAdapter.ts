// Bridge from Velxio's simulator to the pure circuit validator (design D4).
// Nets come from Velxio's buildNetlist().pinNetMap, so breadboard rows, board-internal
// ground ties and wire chains resolve exactly as the simulator resolves them.

import { buildNetlist } from '../../simulation/spice/NetlistBuilder';
import { buildInputFromStore, type StoreSnapshot } from '../../simulation/spice/storeAdapter';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import type { PinNetMap } from '../core/circuitValidator';

export interface SimulatorSlice {
  components: ReadonlyArray<{ id: string; metadataId: string; properties: Record<string, unknown> }>;
  wires: StoreSnapshot['wires'];
  boards: ReadonlyArray<{ id: string; boardKind: StoreSnapshot['boards'][number]['boardKind'] }>;
}

/** Map live board ids to the ids the lesson specs use (for example "arduino-uno-2" -> "arduino-uno"). */
export type BoardIdMap = Readonly<Record<string, string>>;

function remapKeys(map: Map<string, string>, boardIdMap: BoardIdMap | undefined): PinNetMap {
  if (!boardIdMap) return map;
  const out = new Map<string, string>();
  for (const [key, net] of map) {
    const i = key.indexOf(':');
    const id = key.slice(0, i);
    out.set(id in boardIdMap ? `${boardIdMap[id]}${key.slice(i)}` : key, net);
  }
  return out;
}

/** Compute the pin -> net map for a snapshot of components, wires and boards. */
export function netsFromSnapshot(slice: SimulatorSlice, boardIdMap?: BoardIdMap): PinNetMap {
  const snap: StoreSnapshot = {
    components: slice.components.map((c) => ({ id: c.id, metadataId: c.metadataId, properties: c.properties })),
    wires: slice.wires,
    boards: slice.boards.map((b) => ({ id: b.id, boardKind: b.boardKind, pinStates: {} })),
  };
  const { pinNetMap } = buildNetlist(buildInputFromStore(snap));
  return remapKeys(pinNetMap, boardIdMap);
}

let memo:
  | { wires: unknown; components: unknown; boards: unknown; map: unknown; nets: PinNetMap }
  | undefined;

/** Nets of the circuit currently in the simulator, memoised by (wires, components, boards) identity. */
export function netsFromSimulator(boardIdMap?: BoardIdMap): PinNetMap {
  const s = useSimulatorStore.getState();
  if (
    memo &&
    memo.wires === s.wires &&
    memo.components === s.components &&
    memo.boards === s.boards &&
    memo.map === boardIdMap
  ) {
    return memo.nets;
  }
  const nets = netsFromSnapshot(
    { components: s.components as SimulatorSlice['components'], wires: s.wires, boards: s.boards },
    boardIdMap,
  );
  memo = { wires: s.wires, components: s.components, boards: s.boards, map: boardIdMap, nets };
  return nets;
}

/**
 * Pure union-find net builder for tests and non-breadboard circuits. `groundTies` lists pins
 * that are tied together inside a part (for example the GND pins of a board). Net ids are the
 * lexicographically smallest pin key of each group, so they do not depend on wire order.
 */
export function netsFromWires(
  wires: ReadonlyArray<{ start: { componentId: string; pinName: string }; end: { componentId: string; pinName: string } }>,
  groundTies: ReadonlyArray<ReadonlyArray<string>> = [],
): PinNetMap {
  const parent = new Map<string, string>();
  const find = (k: string): string => {
    let root = k;
    while (parent.get(root) !== root) root = parent.get(root)!;
    let cur = k;
    while (parent.get(cur) !== root) {
      const next = parent.get(cur)!;
      parent.set(cur, root);
      cur = next;
    }
    return root;
  };
  const add = (k: string) => {
    if (!parent.has(k)) parent.set(k, k);
  };
  const union = (a: string, b: string) => {
    add(a);
    add(b);
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra < rb ? rb : ra, ra < rb ? ra : rb);
  };
  for (const w of wires) {
    union(`${w.start.componentId}:${w.start.pinName}`, `${w.end.componentId}:${w.end.pinName}`);
  }
  // Ties only matter for pins that are wired, as in Velxio's pinNetMap.
  for (const tie of groundTies) {
    const wired = tie.filter((k) => parent.has(k));
    for (let i = 1; i < wired.length; i++) union(wired[0], wired[i]);
  }
  const out = new Map<string, string>();
  for (const k of parent.keys()) out.set(k, find(k));
  return out;
}
