// Human text for the wiring checklist and the mistake callouts (task 9.9). Pure: no React, no storage.
// Pin and part names come from the same tables as the overlay's labels (lessons/pinLabels.ts), so they match.
import type { Mistake, ValidationResult } from '../../core/circuitValidator';
import type { CircuitSpec, LessonV2, PinGroup, PinRef } from '../../core/types';
import { describePin, displayPinName, partKeyFor } from '../../lessons/pinLabels';
import { BOARD_NAME } from '../../lessons/pinTables';

export type TFn = (key: string, vars?: Record<string, unknown>) => string;

function kindOf(lesson: LessonV2, componentId: string): string {
  if (componentId === lesson.board) return lesson.board;
  return lesson.components.find((c) => c.id === componentId)?.type ?? componentId;
}

/** "Arduino Uno 5V", "Resistor terminal 1", "LED anode (A)". */
export function pinName(t: TFn, lesson: LessonV2, ref: PinRef): string {
  const d = describePin(kindOf(lesson, ref.componentId), ref.pin);
  return t(`wiringGuide.${d.nameKey}`, d.nameVars);
}

export function groupName(t: TFn, lesson: LessonV2, group: PinGroup): string {
  const first = group.anyOf[0];
  return first ? pinName(t, lesson, first) : group.label;
}

/** "The LED", "The resistor", "The Arduino Uno" for the start of a sentence. */
export function partThe(t: TFn, lesson: LessonV2, componentId: string): string {
  if (componentId === lesson.board) return t('wiringGuide.partThe.board', { board: BOARD_NAME[lesson.board] ?? lesson.board });
  const key = partKeyFor(kindOf(lesson, componentId)) ?? 'part';
  return t(`wiringGuide.partThe.${key}`);
}

const isBoard = (lesson: LessonV2, id: string): boolean => id === lesson.board;

function boardPinOf(spec: CircuitSpec, lesson: LessonV2, requirementId: string | undefined): string | null {
  const rc = spec.required.find((r) => r.id === requirementId);
  if (!rc) return null;
  const ref = [...rc.a.anyOf, ...rc.b.anyOf].find((r) => isBoard(lesson, r.componentId));
  return ref ? ref.pin : null;
}

/** One localized sentence for a validator mistake, naming the part and pin. */
export function describeMistake(t: TFn, lesson: LessonV2, spec: CircuitSpec, m: Mistake): string {
  const part = partThe(t, lesson, m.componentId);
  switch (m.kind) {
    case 'reversed':
      return t('wiringGuide.mistake.reversed', { part });
    case 'missingResistor':
      return t('wiringGuide.mistake.missingResistor', { part });
    case 'wrongPin': {
      const board = lesson.board;
      const actual = pinName(t, lesson, { componentId: board, pin: m.actual ?? '' });
      const wanted = boardPinOf(spec, lesson, m.requirementId);
      const expected = wanted !== null ? pinName(t, lesson, { componentId: board, pin: wanted }) : (m.expected ?? '');
      return t('wiringGuide.mistake.wrongPin', { part, actual, expected });
    }
    case 'short': {
      const supply = displayPinName((m.actual ?? '5V / GND').split(' / ')[0]);
      return t('wiringGuide.mistake.short', { supply });
    }
    case 'disconnected':
      return t('wiringGuide.mistake.disconnected', { part });
  }
}

/**
 * The mistakes worth showing. A part with no connection is only a mistake once the learner has started wiring:
 * on an untouched circuit every part is "not connected", which the checklist already says, and the board's own
 * connections are never reported.
 */
export function visibleMistakes(lesson: LessonV2, spec: CircuitSpec, result: ValidationResult | null): Mistake[] {
  if (!result) return [];
  const parts = spec.requiredComponents.filter((id) => !isBoard(lesson, id));
  const disconnected = result.mistakes.filter((m) => m.kind === 'disconnected' && !isBoard(lesson, m.componentId));
  const untouched = parts.length > 0 && disconnected.length === parts.length && result.connections.every((c) => c.status === 'missing');
  return result.mistakes.filter((m) => {
    if (m.kind !== 'disconnected') return true;
    if (isBoard(lesson, m.componentId)) return false;
    return !untouched;
  });
}

export type RowState = 'connected' | 'next' | 'todo';

/** Row states in spec order: connected, the first missing one is "next", the rest "todo". */
export function rowStates(spec: CircuitSpec, result: ValidationResult | null): Array<{ id: string; state: RowState }> {
  const status = new Map((result?.connections ?? []).map((c) => [c.id, c.status] as const));
  let nextTaken = false;
  return spec.required.map((r) => {
    if (status.get(r.id) === 'satisfied') return { id: r.id, state: 'connected' as const };
    if (!nextTaken) {
      nextTaken = true;
      return { id: r.id, state: 'next' as const };
    }
    return { id: r.id, state: 'todo' as const };
  });
}
