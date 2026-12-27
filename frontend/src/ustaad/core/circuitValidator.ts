// Deterministic circuit validator (design: Circuit validator; Requirements 12.1-12.13).
// Pure TypeScript: no React, DOM, fetch or storage. It works on a pin -> net map
// ("componentId:pinName" -> net id) and a CircuitSpec, so it runs in the browser
// without any AI service and gives the same answer for the same circuit.

import type { CircuitSpec, PinGroup, PinRef, PinSwap, RequiredConnection } from './types';

export type PinNetMap = ReadonlyMap<string, string>;

export type MistakeKind = 'reversed' | 'missingResistor' | 'wrongPin' | 'short' | 'disconnected';

export interface Mistake {
  kind: MistakeKind;
  /** The component the mistake is about (for a short: the board whose supply pin is shorted). */
  componentId: string;
  /** The pin label the learner should have used (wrongPin). */
  expected?: string;
  /** The pin the circuit actually uses, or for a short "supply / ground". */
  actual?: string;
  /** The required connection that surfaced the mistake, when there is one. */
  requirementId?: string;
}

export interface ConnectionStatus {
  id: string;
  status: 'satisfied' | 'missing';
}

export interface ValidationResult {
  connections: ConnectionStatus[];
  mistakes: Mistake[];
  complete: boolean;
}

/** Spec type kept for callers; orientations are part of CircuitSpec (types.ts: PinSwap). */
export type OrientedCircuitSpec = CircuitSpec;

export interface ValidationContext {
  /** Ids of boards in the circuit, for example "arduino-uno". Default: ids that look like boards. */
  boardIds?: string[];
  /** Keys ("board:pin") of supply pins. Default: board pins named 5V, 3V3, VIN, VCC, VBUS. */
  supplyPins?: string[];
  /** Keys ("board:pin") of ground pins. Default: board pins named GND, GND.1, ... */
  groundPins?: string[];
  /** Resistor ids. Reserved for callers that want to list them; the checks use net structure only. */
  resistorIds?: string[];
  /** Ids of breadboards. Their pins do not count as "another component" when checking for disconnection. */
  breadboardIds?: string[];
}

const BOARD_ID_RE = /^(arduino|esp32|pico|raspberry|nano|uno|mega)/i;
const BREADBOARD_ID_RE = /^breadboard/i;
const GROUND_NAME_RE = /^(gnd|ground)([._-]?\d+)?$/i;
const SUPPLY_NAME_RE = /^(5v|5v0|3v3|3\.3v|vin|vcc|vbus)([._-]?\d+)?$/i;

const KIND_ORDER: MistakeKind[] = ['reversed', 'missingResistor', 'wrongPin', 'short', 'disconnected'];

export const pinKey = (ref: PinRef): string => `${ref.componentId}:${ref.pin}`;

function splitKey(key: string): PinRef {
  const i = key.indexOf(':');
  return { componentId: key.slice(0, i), pin: key.slice(i + 1) };
}

interface Classifier {
  isBoard(componentId: string): boolean;
  isSupply(key: string): boolean;
  isGround(key: string): boolean;
  isBreadboard(componentId: string): boolean;
}

function makeClassifier(ctx: ValidationContext): Classifier {
  const boardIds = new Set(ctx.boardIds ?? []);
  const useBoardRe = ctx.boardIds === undefined;
  const supply = ctx.supplyPins ? new Set(ctx.supplyPins) : undefined;
  const ground = ctx.groundPins ? new Set(ctx.groundPins) : undefined;
  const breadboards = new Set(ctx.breadboardIds ?? []);
  const isBoard = (id: string) => boardIds.has(id) || (useBoardRe && BOARD_ID_RE.test(id));
  return {
    isBoard,
    isSupply: (key) => (supply ? supply.has(key) : isBoard(splitKey(key).componentId) && SUPPLY_NAME_RE.test(splitKey(key).pin)),
    isGround: (key) => (ground ? ground.has(key) : isBoard(splitKey(key).componentId) && GROUND_NAME_RE.test(splitKey(key).pin)),
    isBreadboard: (id) => breadboards.has(id) || BREADBOARD_ID_RE.test(id),
  };
}

function swapPin(ref: PinRef, o: PinSwap): PinRef {
  if (ref.componentId !== o.componentId) return ref;
  for (const [p, q] of o.swap) {
    if (ref.pin === p) return { ...ref, pin: q };
    if (ref.pin === q) return { ...ref, pin: p };
  }
  return ref;
}

function applyOrientation(rc: RequiredConnection, o: PinSwap): RequiredConnection {
  return {
    ...rc,
    a: { ...rc.a, anyOf: rc.a.anyOf.map((r) => swapPin(r, o)) },
    b: { ...rc.b, anyOf: rc.b.anyOf.map((r) => swapPin(r, o)) },
  };
}

function groupsConnected(nets: PinNetMap, a: PinGroup, b: PinGroup): boolean {
  for (const pa of a.anyOf) {
    const na = nets.get(pinKey(pa));
    if (na === undefined) continue;
    for (const pb of b.anyOf) {
      if (nets.get(pinKey(pb)) === na) return true;
    }
  }
  return false;
}

function countSatisfied(nets: PinNetMap, required: RequiredConnection[]): number {
  let n = 0;
  for (const rc of required) if (groupsConnected(nets, rc.a, rc.b)) n++;
  return n;
}

/** Choose, for every orientable part, the orientation under which most connections hold. */
function resolveOrientations(nets: PinNetMap, spec: OrientedCircuitSpec): RequiredConnection[] {
  const orientations = (spec.orientations ?? []).slice(0, 6);
  if (orientations.length === 0) return spec.required;
  let best = spec.required;
  let bestCount = -1;
  const combos = 1 << orientations.length;
  for (let mask = 0; mask < combos; mask++) {
    let candidate = spec.required;
    orientations.forEach((o, i) => {
      if (mask & (1 << i)) candidate = candidate.map((rc) => applyOrientation(rc, o));
    });
    const count = countSatisfied(nets, candidate);
    if (count > bestCount) {
      best = candidate;
      bestCount = count;
    }
  }
  return best;
}

function refsOfComponent(rc: RequiredConnection, componentId: string): boolean {
  return rc.a.anyOf.some((r) => r.componentId === componentId) || rc.b.anyOf.some((r) => r.componentId === componentId);
}

function netMembers(nets: PinNetMap): Map<string, string[]> {
  const byNet = new Map<string, string[]>();
  for (const [key, net] of nets) {
    const list = byNet.get(net);
    if (list) list.push(key);
    else byNet.set(net, [key]);
  }
  for (const list of byNet.values()) list.sort();
  return byNet;
}

export function validateCircuit(nets: PinNetMap, spec: OrientedCircuitSpec, ctx: ValidationContext = {}): ValidationResult {
  const cls = makeClassifier(ctx);
  const required = resolveOrientations(nets, spec);
  const members = netMembers(nets);
  const reqIndex = new Map(required.map((rc, i) => [rc.id, i] as const));

  const connections: ConnectionStatus[] = required.map((rc) => ({
    id: rc.id,
    status: groupsConnected(nets, rc.a, rc.b) ? 'satisfied' : 'missing',
  }));
  const satisfied = new Set(connections.filter((c) => c.status === 'satisfied').map((c) => c.id));

  const mistakes: Mistake[] = [];
  const firstRequirementOf = (componentId: string): string | undefined =>
    required.find((rc) => refsOfComponent(rc, componentId))?.id;

  // Reversed polarity: a missing connection to one LED pin would hold on the other pin.
  const explained = new Set<string>();
  const reversedLeds = new Set<string>();
  for (const led of spec.polarized) {
    const swapOrient: PinSwap = { componentId: led.componentId, swap: [[led.anode, led.cathode]] };
    for (const rc of required) {
      if (satisfied.has(rc.id) || !refsOfComponent(rc, led.componentId)) continue;
      const swapped = applyOrientation(rc, swapOrient);
      if (groupsConnected(nets, swapped.a, swapped.b)) {
        explained.add(rc.id);
        if (!reversedLeds.has(led.componentId)) {
          reversedLeds.add(led.componentId);
          mistakes.push({ kind: 'reversed', componentId: led.componentId, requirementId: rc.id });
        }
      }
    }
  }

  // Missing resistor: an LED terminal sits on a board source pin (supply or output) and
  // the other terminal on ground, so nothing limits the current.
  for (const ledId of spec.seriesResistorFor) {
    const led = spec.polarized.find((p) => p.componentId === ledId);
    if (!led) continue;
    const netA = nets.get(`${ledId}:${led.anode}`);
    const netC = nets.get(`${ledId}:${led.cathode}`);
    if (netA === undefined || netC === undefined) continue;
    const hasSource = (net: string) =>
      (members.get(net) ?? []).some((k) => cls.isBoard(splitKey(k).componentId) && !cls.isGround(k));
    const hasGround = (net: string) => (members.get(net) ?? []).some((k) => cls.isGround(k));
    if ((hasSource(netA) && hasGround(netC)) || (hasSource(netC) && hasGround(netA))) {
      mistakes.push({ kind: 'missingResistor', componentId: ledId, requirementId: firstRequirementOf(ledId) });
    }
  }

  // Wrong pin: a component pin of an unsatisfied connection is on a different board pin.
  const seenWrong = new Set<string>();
  for (const rc of required) {
    if (satisfied.has(rc.id) || explained.has(rc.id)) continue;
    const sides: Array<[PinGroup, PinGroup]> = [[rc.a, rc.b], [rc.b, rc.a]];
    for (const [src, target] of sides) {
      const targetAllBoard = target.anyOf.length > 0 && target.anyOf.every((r) => cls.isBoard(r.componentId));
      if (!targetAllBoard) continue;
      const targetKeys = new Set(target.anyOf.map(pinKey));
      for (const p of src.anyOf) {
        if (cls.isBoard(p.componentId)) continue;
        const net = nets.get(pinKey(p));
        if (net === undefined) continue;
        for (const k of members.get(net) ?? []) {
          const other = splitKey(k);
          if (!cls.isBoard(other.componentId) || targetKeys.has(k)) continue;
          const id = `${rc.id}|${p.componentId}|${k}`;
          if (seenWrong.has(id)) continue;
          seenWrong.add(id);
          mistakes.push({
            kind: 'wrongPin',
            componentId: p.componentId,
            expected: target.label,
            actual: other.pin,
            requirementId: rc.id,
          });
        }
      }
    }
  }

  // Short circuit: a supply pin and a ground pin on one net.
  for (const net of [...members.keys()].sort()) {
    const keys = members.get(net)!;
    const supply = keys.find((k) => cls.isSupply(k));
    const ground = keys.find((k) => cls.isGround(k));
    if (supply !== undefined && ground !== undefined) {
      mistakes.push({
        kind: 'short',
        componentId: splitKey(supply).componentId,
        actual: `${splitKey(supply).pin} / ${splitKey(ground).pin}`,
      });
    }
  }

  // Disconnected: a required component shares no net with any other component's pin.
  for (const componentId of spec.requiredComponents) {
    let connected = false;
    for (const [key, net] of nets) {
      if (splitKey(key).componentId !== componentId) continue;
      if ((members.get(net) ?? []).some((k) => {
        const id = splitKey(k).componentId;
        return id !== componentId && !cls.isBreadboard(id);
      })) {
        connected = true;
        break;
      }
    }
    if (!connected) {
      mistakes.push({ kind: 'disconnected', componentId, requirementId: firstRequirementOf(componentId) });
    }
  }

  mistakes.sort((x, y) => {
    const rx = x.requirementId === undefined ? Infinity : (reqIndex.get(x.requirementId) ?? Infinity);
    const ry = y.requirementId === undefined ? Infinity : (reqIndex.get(y.requirementId) ?? Infinity);
    if (rx !== ry) return rx < ry ? -1 : 1;
    const kx = KIND_ORDER.indexOf(x.kind);
    const ky = KIND_ORDER.indexOf(y.kind);
    if (kx !== ky) return kx - ky;
    if (x.componentId !== y.componentId) return x.componentId < y.componentId ? -1 : 1;
    const ax = `${x.expected ?? ''}|${x.actual ?? ''}`;
    const ay = `${y.expected ?? ''}|${y.actual ?? ''}`;
    return ax < ay ? -1 : ax > ay ? 1 : 0;
  });

  return {
    connections,
    mistakes,
    complete: connections.every((c) => c.status === 'satisfied') && mistakes.length === 0,
  };
}

