// Session state for the wiring guide's difficulty (task 9.14).
//
//  - a per-topic override of the learner's default (kept for the browser session, never in the simulator stores)
//  - which wire steps the learner has already checked with "Check my circuit" (unlocks Challenge's checklist and hints)
//
// The learner's default lives in prefs.wiringDifficulty. Module assessment topics are forced to Challenge.
import { useCallback, useSyncExternalStore } from 'react';
import { effectiveDifficulty, guidanceFor, type Guidance, type WiringDifficulty } from '../core/guidance';
import { usePrefs } from '../hooks/usePrefs';
import { getLesson } from '../lessons';
import { loadPrefs } from './storage/prefs';
import { lessonSession } from './lessonSession';

const KEY = 'ustaad-wiring-override';
let overrides: Record<string, WiringDifficulty> = read();
let checked = new Set<string>();
let version = 0;
const listeners = new Set<() => void>();

function read(): Record<string, WiringDifficulty> {
  try {
    const raw = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(KEY) : null;
    const v = raw ? (JSON.parse(raw) as unknown) : null;
    if (!v || typeof v !== 'object') return {};
    const out: Record<string, WiringDifficulty> = {};
    for (const [k, m] of Object.entries(v as Record<string, unknown>)) {
      if (m === 'guided' || m === 'practice' || m === 'challenge') out[k] = m;
    }
    return out;
  } catch {
    return {};
  }
}
function write(): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(overrides));
  } catch {
    /* storage unavailable: the override lasts until reload */
  }
}
function emit(): void {
  version++;
  for (const l of [...listeners]) l();
}

export const subscribeWiringGuidance = (cb: () => void): (() => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};
export const getWiringGuidanceVersion = (): number => version;

const stepKey = (lessonId: string, step: number) => `${lessonId}#${step}`;

export const getOverride = (lessonId: string): WiringDifficulty | null => overrides[lessonId] ?? null;
export function setOverride(lessonId: string, mode: WiringDifficulty | null): void {
  const next = { ...overrides };
  if (mode) next[lessonId] = mode;
  else delete next[lessonId];
  overrides = next;
  write();
  emit();
}
export const isChecked = (lessonId: string, step: number): boolean => checked.has(stepKey(lessonId, step));
export function markChecked(lessonId: string, step: number): void {
  const k = stepKey(lessonId, step);
  if (checked.has(k)) return;
  checked = new Set(checked).add(k);
  emit();
}
/** Forget all checks (a topic start does this; overrides stay). Used by tests too. */
export function resetChecked(): void {
  if (checked.size === 0) return;
  checked = new Set();
  emit();
}
export function resetWiringGuidance(): void {
  overrides = {};
  checked = new Set();
  write();
  emit();
}

let lastStart = lessonSession.getSnapshot().startId;
lessonSession.subscribe(() => {
  const id = lessonSession.getSnapshot().startId;
  if (id !== lastStart) {
    lastStart = id;
    resetChecked();
  }
});

/** The effective difficulty of a topic (reads the learner's default from prefs). */
export function difficultyOf(lessonId: string | null | undefined, preferred?: WiringDifficulty): WiringDifficulty {
  const lesson = lessonId ? getLesson(lessonId) : undefined;
  return effectiveDifficulty(lesson ?? {}, lessonId ? getOverride(lessonId) : null, preferred ?? loadPrefs().wiringDifficulty);
}

/** Guidance for a step outside React (the hint session uses this for its limit). */
export function guidanceOf(lessonId: string, step: number, hintsUsed = 0): Guidance {
  return guidanceFor(difficultyOf(lessonId), hintsUsed, isChecked(lessonId, step));
}

export interface WiringDifficultyState {
  difficulty: WiringDifficulty;
  /** The learner's own default (prefs). */
  preferred: WiringDifficulty;
  /** The learner chose a different mode for this topic. */
  overridden: boolean;
  /** Module assessment topic: Challenge, not changeable. */
  forced: boolean;
  set: (mode: WiringDifficulty) => void;
  guidance: Guidance;
}

/** Difficulty and guidance for a step, live. `mode` replaces everything (tests and previews). */
export function useWiringDifficulty(lessonId: string | null, step: number | null, hintsUsed = 0, mode?: WiringDifficulty): WiringDifficultyState {
  useSyncExternalStore(subscribeWiringGuidance, getWiringGuidanceVersion, getWiringGuidanceVersion);
  const [prefs] = usePrefs();
  const lesson = lessonId ? getLesson(lessonId) : undefined;
  const forced = !!lesson?.isChallenge;
  const override = lessonId ? getOverride(lessonId) : null;
  const difficulty = mode ?? effectiveDifficulty(lesson ?? {}, override, prefs.wiringDifficulty);
  const wasChecked = lessonId !== null && step !== null && isChecked(lessonId, step);
  const set = useCallback((m: WiringDifficulty) => lessonId && setOverride(lessonId, m), [lessonId]);
  return {
    difficulty,
    preferred: prefs.wiringDifficulty,
    overridden: override !== null && !forced,
    forced,
    set,
    guidance: guidanceFor(difficulty, hintsUsed, wasChecked),
  };
}
