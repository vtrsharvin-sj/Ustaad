// Hints and solutions of wire steps in Hindi and Tamil without the translation service (task 22.6).
//
// circuits.ts builds the English hints and solution of every wire step from a short definition (the
// connections in compact notation plus one authored concept sentence). This module builds the same texts
// from the same definition with hand-written sentence patterns, part names and concept sentences from
// i18n/circuits.{hi,ta}.json. Board names, pin names and part ids (13, A0, GND, r1, led1, A, C) stay literal.
// With the English patterns the output is identical to circuits.ts (tested), so the two cannot drift.
// Missing Hindi or Tamil text returns undefined, and the caller falls back to runtime translation.
import { getLesson } from './index';
import { getCircuitDef, type CircuitDef } from './circuits';
import { BOARD_NAME, PART_NAME } from './pinTables';
import circuitsHi from './i18n/circuits.hi.json';
import circuitsTa from './i18n/circuits.ta.json';
import type { CircuitExplain } from './circuitExplain';

export type CircuitTextLang = 'en' | 'hi' | 'ta';

export interface CircuitPhrases {
  boardPin: string;
  boardGnd: string;
  board5v: string;
  part: string;
  partFallback: string;
  partPin: string;
  ledAnode: string;
  ledCathode: string;
  listItem: string;
  listSep: string;
  hint2Build: string;
  hint2BuildNone: string;
  hint3Build: string;
  hint3BuildNone: string;
  hint2Inspect: string;
  hint2InspectNone: string;
  hint3Inspect: string;
  hint3InspectNone: string;
  solutionBuildOne: string;
  solutionBuild: string;
  solutionInspect: string;
  solutionNone: string;
}

export interface CircuitBundle {
  v: 1;
  phrases: CircuitPhrases;
  /** Part names by Wokwi type (falls back to the English name). */
  parts: Record<string, string>;
  /** Concept sentence (hint 1) per "lessonId#step". */
  concepts: Record<string, string>;
  /** Why it works and what to expect, per "lessonId#step". */
  explain: Record<string, CircuitExplain>;
}

/** The English patterns used by circuits.ts. */
export const EN_PHRASES: CircuitPhrases = {
  boardPin: '{{board}} pin {{pin}}',
  boardGnd: '{{board}} GND',
  board5v: '{{board}} 5V',
  part: '{{name}} {{id}}',
  partFallback: 'part',
  partPin: '{{part}} pin {{pin}}',
  ledAnode: '{{part}} anode (A)',
  ledCathode: '{{part}} cathode (C)',
  listItem: '{{i}}. {{a}} to {{b}}',
  listSep: ', ',
  hint2Build: 'You need the {{board}} and these parts: {{parts}}.',
  hint2BuildNone: 'Use the {{board}} pins shown on the canvas.',
  hint3Build: 'Draw a wire from {{a}} to {{b}}. Then continue down the list in the checklist.',
  hint3BuildNone: 'Follow the checklist.',
  hint2Inspect: 'Find these parts on the canvas: {{parts}}.',
  hint2InspectNone: 'Find the {{board}} and the parts on the canvas.',
  hint3Inspect: 'Click the wire between {{a}} and {{b}} to follow where it goes.',
  hint3InspectNone: 'Click each part to see its labelled pins.',
  solutionBuildOne: 'Draw 1 wire:\n{{list}}',
  solutionBuild: 'Draw {{count}} wires:\n{{list}}',
  solutionInspect: 'The circuit is already wired. These are the {{count}} connections:\n{{list}}',
  solutionNone: 'Nothing needs to be wired in this step. Look at each part and its labelled pins.',
};

const BUNDLES: Record<'hi' | 'ta', CircuitBundle> = {
  hi: circuitsHi as CircuitBundle,
  ta: circuitsTa as CircuitBundle,
};

export function circuitBundle(lng: 'hi' | 'ta'): CircuitBundle {
  return BUNDLES[lng];
}

const fill = (tpl: string, vars: Record<string, string | number>): string =>
  tpl.replace(/\{\{(\w+)\}\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));

export interface CircuitText {
  hints: [string, string, string];
  solution: string;
}

function build(lessonId: string, def: CircuitDef, phrases: CircuitPhrases, parts: Record<string, string>, concept: string): CircuitText | undefined {
  const lesson = getLesson(lessonId);
  if (!lesson) return undefined;
  const board = lesson.board;
  const boardName = BOARD_NAME[board] ?? board;
  const types = new Map(lesson.components.map((c) => [c.id, c.type]));
  const partName = (id: string) => {
    const t = types.get(id);
    const name = t ? parts[t] ?? PART_NAME[t] ?? phrases.partFallback : phrases.partFallback;
    return fill(phrases.part, { name, id });
  };
  const label = (token: string): string => {
    if (token === 'GND') return fill(phrases.boardGnd, { board: boardName });
    if (token === '5V') return fill(phrases.board5v, { board: boardName });
    const colon = token.indexOf(':');
    if (colon < 0) return fill(phrases.boardPin, { board: boardName, pin: token });
    const id = token.slice(0, colon);
    const pin = token.slice(colon + 1);
    if (types.get(id) === 'wokwi-led') return fill(pin === 'A' ? phrases.ledAnode : phrases.ledCathode, { part: partName(id) });
    return fill(phrases.partPin, { part: partName(id), pin });
  };
  const partIds: string[] = [];
  for (const [a, b] of def.wires) {
    for (const t of [a, b]) {
      if (!t.includes(':')) continue;
      const id = t.split(':')[0];
      if (!partIds.includes(id)) partIds.push(id);
    }
  }
  const names = [...new Set(partIds.map(partName))].join(phrases.listSep);
  const pairs = def.wires.map(([a, b]) => [label(a), label(b)] as const);
  const first = pairs[0];
  const list = pairs.map(([a, b], i) => fill(phrases.listItem, { i: i + 1, a, b })).join('\n');
  const build = def.mode === 'build';
  const hints: [string, string, string] = [
    concept,
    partIds.length ? fill(build ? phrases.hint2Build : phrases.hint2Inspect, { board: boardName, parts: names }) : fill(build ? phrases.hint2BuildNone : phrases.hint2InspectNone, { board: boardName }),
    first ? fill(build ? phrases.hint3Build : phrases.hint3Inspect, { a: first[0], b: first[1] }) : build ? phrases.hint3BuildNone : phrases.hint3InspectNone,
  ];
  const n = pairs.length;
  const solution = build
    ? fill(n === 1 ? phrases.solutionBuildOne : phrases.solutionBuild, { count: n, list })
    : n
      ? fill(phrases.solutionInspect, { count: n, list })
      : phrases.solutionNone;
  return { hints, solution };
}

/** Hints and solution of a wire step in `lng`, or undefined when there is no circuit or no bundled text. */
export function circuitText(lessonId: string, step: number, lng: CircuitTextLang): CircuitText | undefined {
  const def = getCircuitDef(lessonId, step);
  if (!def) return undefined;
  if (lng === 'en') return build(lessonId, def, EN_PHRASES, {}, def.concept);
  const b = BUNDLES[lng];
  const concept = b.concepts[`${lessonId}#${step}`];
  if (!concept) return undefined;
  return build(lessonId, def, b.phrases, b.parts, concept);
}

/** Bundled "why it works" and "what to expect" in Hindi or Tamil. */
export function bundledExplain(lessonId: string, step: number, lng: CircuitTextLang): CircuitExplain | undefined {
  if (lng === 'en') return undefined;
  return BUNDLES[lng].explain[`${lessonId}#${step}`];
}

/**
 * The bundled translation of one shown English hint or solution, or undefined. Only text that is exactly
 * the generated circuit text is replaced, so authored step hints are never swapped for something else.
 */
export function bundledHintText(lessonId: string, step: number, english: string, lng: CircuitTextLang): string | undefined {
  if (lng === 'en') return undefined;
  const en = circuitText(lessonId, step, 'en');
  const local = circuitText(lessonId, step, lng);
  if (!en || !local) return undefined;
  const i = en.hints.indexOf(english);
  if (i >= 0) return local.hints[i];
  return english === en.solution ? local.solution : undefined;
}

/** Same rule for the circuit-complete explanation texts. */
export function bundledExplainText(lessonId: string, step: number, english: string, lng: CircuitTextLang, enExplain: CircuitExplain | undefined): string | undefined {
  const local = bundledExplain(lessonId, step, lng);
  if (!local || !enExplain) return undefined;
  if (english === enExplain.why) return local.why;
  if (english === enExplain.expected) return local.expected;
  return undefined;
}
