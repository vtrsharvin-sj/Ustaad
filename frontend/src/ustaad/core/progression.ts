// Pure progression logic (design: Data Models > Progression logic; decision D8).
// No React, DOM, fetch or storage imports (types only). `now` is always passed in.
import type { ProgressDoc, ProgressEvent } from '../services/storage/types';
import type { SkillId } from './types';

/** Minimal lesson shape, so property tests can generate lessons. LessonV2 satisfies it. */
export interface ProgLesson {
  id: string;
  num: number;
  level: number;
  isChallenge: boolean;
  steps: ReadonlyArray<{ type: 'explain' | 'wire' | 'code' | 'run' | 'quiz'; content: string }>;
  skills?: readonly SkillId[];
}

export interface LastLesson {
  id: string;
  step: number;
}

export interface ViewOpts {
  /** View-only: treats every level as unlocked. Never changes the stored doc. */
  teacherMode?: boolean;
}

export type LessonState = 'completed' | 'active' | 'available' | 'locked';

export const LESSONS_PER_LEVEL_REQUIRED = 7;
export const LEVELS = [1, 2, 3, 4, 5] as const;
export const XP_STEP = 5;
export const XP_STEP_ASSISTED = 2;
export const XP_QUIZ = 10;
export const XP_LESSON = 20;

// ---------------------------------------------------------------- events

/**
 * Idempotent append. An event is a duplicate when an event of the same kind
 * (`k`) and `key` already exists; the SAME doc object is returned then.
 * Consequence: if a step key is first recorded assisted, a later unassisted
 * event is ignored (and vice versa): the first occurrence wins.
 */
export function addEvent(doc: ProgressDoc, ev: ProgressEvent): ProgressDoc {
  if (doc.events.some((e) => e.k === ev.k && e.key === ev.key)) return doc;
  return { ...doc, events: [...doc.events, ev] };
}

/** First occurrence per (kind, key). */
function uniqueEvents(doc: ProgressDoc): ProgressEvent[] {
  const seen = new Set<string>();
  const out: ProgressEvent[] = [];
  for (const e of doc.events) {
    const id = `${e.k}:${e.key}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(e);
  }
  return out;
}

/** XP = 5 x unassisted steps + 2 x assisted steps + 10 x quizzes + 20 x lessons (unique keys, first wins). */
export function xp(doc: ProgressDoc): number {
  let total = 0;
  for (const e of uniqueEvents(doc)) {
    if (e.k === 'step') total += e.assisted ? XP_STEP_ASSISTED : XP_STEP;
    else if (e.k === 'quiz') total += XP_QUIZ;
    else total += XP_LESSON;
  }
  return total;
}

export function completedLessonIds(doc: ProgressDoc): Set<string> {
  const s = new Set<string>();
  for (const e of doc.events) if (e.k === 'lesson') s.add(e.key);
  return s;
}

// ---------------------------------------------------------------- unlocks

function completedInLevel(level: number, doc: ProgressDoc, lessons: readonly ProgLesson[]): number {
  const done = completedLessonIds(doc);
  return lessons.filter((l) => l.level === level && done.has(l.id)).length;
}

function challengeOf(level: number, lessons: readonly ProgLesson[]): ProgLesson | undefined {
  return lessons.find((l) => l.level === level && l.isChallenge);
}

/** {1} union {N+1 : >= 7 completed lessons in level N and level N's challenge completed}. */
export function eligibleLevels(doc: ProgressDoc, lessons: readonly ProgLesson[]): number[] {
  const out = new Set<number>([1]);
  const done = completedLessonIds(doc);
  for (const n of LEVELS) {
    if (n >= LEVELS[LEVELS.length - 1]) continue;
    const ch = challengeOf(n, lessons);
    if (
      completedInLevel(n, doc, lessons) >= LESSONS_PER_LEVEL_REQUIRED &&
      ch !== undefined &&
      done.has(ch.id)
    ) {
      out.add(n + 1);
    }
  }
  return [...out].sort((a, b) => a - b);
}

/** Stored (sticky) union eligible, sorted and de-duplicated. */
export function unlockedLevels(doc: ProgressDoc, lessons: readonly ProgLesson[]): number[] {
  return [...new Set([1, ...doc.unlockedLevels, ...eligibleLevels(doc, lessons)])].sort((a, b) => a - b);
}

/** Returns a doc whose stored unlockedLevels has grown to include eligible levels. Same doc if no growth. */
export function withUnlocks(doc: ProgressDoc, lessons: readonly ProgLesson[]): ProgressDoc {
  const next = unlockedLevels(doc, lessons);
  const cur = [...new Set(doc.unlockedLevels)].sort((a, b) => a - b);
  if (next.length === cur.length && next.every((v, i) => v === cur[i])) return doc;
  return { ...doc, unlockedLevels: next };
}

export function isLevelUnlocked(
  level: number,
  doc: ProgressDoc,
  lessons: readonly ProgLesson[],
  opts: ViewOpts = {},
): boolean {
  if (opts.teacherMode) return true;
  return unlockedLevels(doc, lessons).includes(level);
}

export interface UnlockRequirements {
  level: number;
  /** null for level 1. */
  prevLevel: number | null;
  /** max(0, 7 - completed lessons in prevLevel). */
  lessonsNeeded: number;
  challengeDone: boolean;
  challengeLessonId: string | null;
  /** True exactly when the level is eligible (no remaining conditions). Level 1 is always satisfied. */
  satisfied: boolean;
}

export function unlockRequirements(
  level: number,
  doc: ProgressDoc,
  lessons: readonly ProgLesson[],
): UnlockRequirements {
  if (level <= 1) {
    return { level, prevLevel: null, lessonsNeeded: 0, challengeDone: true, challengeLessonId: null, satisfied: true };
  }
  const prev = level - 1;
  const ch = challengeOf(prev, lessons);
  const challengeDone = ch !== undefined && completedLessonIds(doc).has(ch.id);
  const lessonsNeeded = Math.max(0, LESSONS_PER_LEVEL_REQUIRED - completedInLevel(prev, doc, lessons));
  return {
    level,
    prevLevel: prev,
    lessonsNeeded,
    challengeDone,
    challengeLessonId: ch?.id ?? null,
    satisfied: lessonsNeeded === 0 && challengeDone,
  };
}

// ---------------------------------------------------------------- lesson states and recommendation

export function lessonState(
  lesson: ProgLesson,
  doc: ProgressDoc,
  lessons: readonly ProgLesson[],
  lastLesson: LastLesson | null | undefined,
  opts: ViewOpts = {},
): LessonState {
  if (completedLessonIds(doc).has(lesson.id)) return 'completed';
  if (!isLevelUnlocked(lesson.level, doc, lessons, opts)) return 'locked';
  if (lastLesson && lastLesson.id === lesson.id) return 'active';
  return 'available';
}

/**
 * Saved last lesson and step when that lesson exists, is not completed and is unlocked;
 * otherwise the lowest-numbered unlocked, incomplete lesson; null when none.
 */
export function recommendedTarget(
  doc: ProgressDoc,
  lessons: readonly ProgLesson[],
  lastLesson: LastLesson | null | undefined,
  opts: ViewOpts = {},
): { lessonId: string; step: number } | null {
  const done = completedLessonIds(doc);
  if (lastLesson) {
    const l = lessons.find((x) => x.id === lastLesson.id);
    if (l && !done.has(l.id) && isLevelUnlocked(l.level, doc, lessons, opts)) {
      return { lessonId: l.id, step: lastLesson.step };
    }
  }
  const next = [...lessons]
    .sort((a, b) => a.num - b.num)
    .find((l) => !done.has(l.id) && isLevelUnlocked(l.level, doc, lessons, opts));
  return next ? { lessonId: next.id, step: 0 } : null;
}

// ---------------------------------------------------------------- mastery and streak

/** Per skill: completed tagged lessons / tagged lessons. Skills with no tagged lesson are omitted. */
export function mastery(doc: ProgressDoc, lessons: readonly ProgLesson[]): Partial<Record<SkillId, number>> {
  const done = completedLessonIds(doc);
  const tagged = new Map<SkillId, number>();
  const completed = new Map<SkillId, number>();
  for (const l of lessons) {
    for (const s of new Set(l.skills ?? [])) {
      tagged.set(s, (tagged.get(s) ?? 0) + 1);
      if (done.has(l.id)) completed.set(s, (completed.get(s) ?? 0) + 1);
    }
  }
  const out: Partial<Record<SkillId, number>> = {};
  for (const [s, n] of tagged) out[s] = (completed.get(s) ?? 0) / n;
  return out;
}

function dayIndex(d: Date): number {
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
}

/**
 * Length of the run of consecutive local days (with a step event) ending at the latest such day;
 * 0 when there are none or the latest day is before yesterday. Only 'step' events count
 * (migrated lesson events carry no real date and are ignored).
 */
export function streak(doc: ProgressDoc, now: Date): number {
  const days = new Set<number>();
  for (const e of doc.events) {
    if (e.k !== 'step') continue;
    const d = new Date(e.at);
    if (Number.isNaN(d.getTime())) continue;
    days.add(dayIndex(d));
  }
  if (days.size === 0) return 0;
  const sorted = [...days].sort((a, b) => a - b);
  const latest = sorted[sorted.length - 1];
  if (latest < dayIndex(now) - 1) return 0;
  let run = 1;
  for (let i = sorted.length - 2; i >= 0 && sorted[i] === sorted[i + 1] - 1; i--) run++;
  return run;
}

// ---------------------------------------------------------------- stats

export interface Stats {
  totalXp: number;
  lessonsCompleted: number;
  totalLessons: number;
  /** lessonsCompleted / totalLessons, in [0, 1]. */
  overallProgress: number;
  /**
   * Level of the recommended lesson; when everything is done (or nothing is available),
   * the highest unlocked level.
   */
  currentLevel: number;
  /** Skills with at least one tagged lesson whose mastery is 1. */
  skillsMastered: number;
  streak: number;
}

export interface StatsOpts extends ViewOpts {
  lastLesson?: LastLesson | null;
}

export function stats(
  doc: ProgressDoc,
  lessons: readonly ProgLesson[],
  now: Date,
  opts: StatsOpts = {},
): Stats {
  const ids = new Set(lessons.map((l) => l.id));
  const done = completedLessonIds(doc);
  let lessonsCompleted = 0;
  for (const id of done) if (ids.has(id)) lessonsCompleted++;
  const totalLessons = lessons.length;
  const rec = recommendedTarget(doc, lessons, opts.lastLesson, opts);
  const recLesson = rec ? lessons.find((l) => l.id === rec.lessonId) : undefined;
  const unlocked = unlockedLevels(doc, lessons);
  const currentLevel = recLesson ? recLesson.level : unlocked[unlocked.length - 1];
  const m = mastery(doc, lessons);
  const skillsMastered = Object.values(m).filter((v) => v === 1).length;
  return {
    totalXp: xp(doc),
    lessonsCompleted,
    totalLessons,
    overallProgress: totalLessons === 0 ? 0 : lessonsCompleted / totalLessons,
    currentLevel,
    skillsMastered,
    streak: streak(doc, now),
  };
}
