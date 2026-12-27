// What the wiring guide points at, decided from the validator result (pure; task 9.8).
import type { ValidationResult } from '../../core/circuitValidator';
import { guidanceFor } from '../../core/guidance';
import type { PinRef, RequiredConnection } from '../../core/types';
import { getStepCircuit } from '../../lessons/circuits';
import type { WiringDifficulty } from '../../services/storage/prefs';
import { closestPair, type Pt } from './geometry';

/**
 * The first required connection that is still missing, in spec order, for a step the learner builds. Null for
 * a step that is traced rather than built, when everything is connected, or when there is no result.
 */
export function nextMissingConnection(
  lessonId: string | null,
  step: number | null,
  mode: 'build' | 'inspect' | null,
  result: ValidationResult | null,
): RequiredConnection | null {
  if (!lessonId || step === null || mode !== 'build' || !result) return null;
  const missing = result.connections.find((c) => c.status === 'missing');
  if (!missing) return null;
  return getStepCircuit(lessonId, step)?.spec.required.find((r) => r.id === missing.id) ?? null;
}

export interface GuideVisibility {
  /** Rings and labels on the two pins. */
  rings: boolean;
  /** The animated path between them. */
  path: boolean;
}

/**
 * Guided shows rings and the path. Practice and Challenge show nothing on their own; a level-3 hint rings the
 * pins in any difficulty (requirement 15.3) but never draws the path.
 */
export function guideVisibility(mode: WiringDifficulty, hintActive: boolean): GuideVisibility {
  const g = guidanceFor(mode);
  return { rings: g.pinHighlights || hintActive, path: g.animatedPath };
}

/**
 * Picks one pin per end: the closest pair among the pins that satisfy each end (a ground group lists every GND
 * pad, and the nearest one makes the shortest, clearest wire). `resolve` returns a pin's position or null.
 */
export function pickPair<T extends Pt>(
  a: readonly PinRef[],
  b: readonly PinRef[],
  resolve: (ref: PinRef) => T | null,
): [T, T] | null {
  const ra = a.map(resolve).filter((p): p is T => p !== null);
  const rb = b.map(resolve).filter((p): p is T => p !== null);
  const pair = closestPair(ra, rb);
  return pair ? [ra[pair[0]], rb[pair[1]]] : null;
}
