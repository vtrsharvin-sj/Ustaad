// Pure gamification rules: streaks, weekly goal, skill mastery, achievements, XP history,
// module completion and certificate eligibility (design: Progression logic).
// No React, DOM, fetch or storage imports (types only). `now` is always passed in.
//
// Dates are never invented. Events created by a migration (`imported: true`) carry the
// migration time, not the real completion time, so they are EXCLUDED from streaks, the
// weekly count and every date shown to the learner. They still count as completed work
// (XP, mastery, unlocks and achievement conditions).
import type { ProgressDoc, ProgressEvent } from '../services/storage/types';
import type { ProgLesson } from './progression';
import type { SkillId } from './types';

export const SKILL_IDS: readonly SkillId[] = [
  'leds',
  'digital-output',
  'digital-input',
  'analog-input',
  'pwm',
  'sound',
  'sensors',
  'motors',
  'debugging',
  'planning',
];

const isImported = (e: ProgressEvent): boolean => e.k === 'lesson' && e.imported === true;

function completedIds(doc: ProgressDoc): Set<string> {
  const s = new Set<string>();
  for (const e of doc.events) if (e.k === 'lesson') s.add(e.key);
  return s;
}

// ---------------------------------------------------------------- streak and weekly goal

function dayIndex(d: Date): number {
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
}

/** Sorted distinct local day indexes that have a real step event. */
function stepDays(doc: ProgressDoc): number[] {
  const days = new Set<number>();
  for (const e of doc.events) {
    if (e.k !== 'step') continue;
    for (const stamp of [e.at, ...(Array.isArray(e.otherStudyTimes) ? e.otherStudyTimes : [])]) {
      const d = new Date(stamp);
      if (!Number.isNaN(d.getTime())) days.add(dayIndex(d));
    }
  }
  return [...days].sort((a, b) => a - b);
}

/**
 * Length of the run of consecutive local days with a step event ending at the latest such day;
 * 0 when there is none or the latest day is before yesterday.
 */
export function streak(doc: ProgressDoc, now: Date): number {
  const sorted = stepDays(doc);
  if (sorted.length === 0) return 0;
  const latest = sorted[sorted.length - 1];
  if (latest < dayIndex(now) - 1) return 0;
  let run = 1;
  for (let i = sorted.length - 2; i >= 0 && sorted[i] === sorted[i + 1] - 1; i--) run++;
  return run;
}

/** Longest run of consecutive local days with a step event, ever. */
export function longestStreak(doc: ProgressDoc): number {
  const sorted = stepDays(doc);
  let best = 0;
  let run = 0;
  for (let i = 0; i < sorted.length; i++) {
    run = i > 0 && sorted[i] === sorted[i - 1] + 1 ? run + 1 : 1;
    if (run > best) best = run;
  }
  return best;
}

/** Local Monday 00:00 of the week containing `now`. */
export function weekStart(now: Date): Date {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const sinceMonday = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - sinceMonday);
  return d;
}

/** Number of distinct topics completed in the current local Monday-to-Sunday week (imported events excluded). */
export function weeklyCount(doc: ProgressDoc, now: Date): number {
  const start = weekStart(now);
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  const ids = new Set<string>();
  for (const e of doc.events) {
    if (e.k !== 'lesson' || isImported(e)) continue;
    const t = new Date(e.at);
    if (Number.isNaN(t.getTime())) continue;
    if (t >= start && t < end) ids.add(e.key);
  }
  return ids.size;
}

export interface WeeklyGoalProgress {
  count: number;
  goal: number;
  /** count / goal, capped to [0, 1]. */
  fraction: number;
  met: boolean;
}

export function weeklyGoalProgress(doc: ProgressDoc, now: Date): WeeklyGoalProgress {
  const count = weeklyCount(doc, now);
  const goal = doc.weeklyGoal;
  const fraction = goal > 0 ? Math.min(1, count / goal) : 0;
  return { count, goal, fraction, met: goal > 0 && count >= goal };
}

// ---------------------------------------------------------------- mastery

/** Per skill: completed tagged lessons / tagged lessons, in [0, 1]. Skills with no tagged lesson are omitted. */
export function mastery(doc: ProgressDoc, lessons: readonly ProgLesson[]): Partial<Record<SkillId, number>> {
  const done = completedIds(doc);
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

// ---------------------------------------------------------------- achievements

export type AchievementId =
  | 'first-spark'
  | 'first-circuit'
  | 'led-master'
  | 'debug-detective'
  | 'sensor-explorer'
  | 'arduino-architect';

export interface AchievementDef {
  id: AchievementId;
  /** i18n keys (Ustaad instance). */
  nameKey: string;
  conditionKey: string;
  /** True when the achievement is earned by `doc`. Monotonic in the event list. */
  predicate: (doc: ProgressDoc, lessons: readonly ProgLesson[]) => boolean;
}

function stepKeyType(key: string, lessons: readonly ProgLesson[]): string | undefined {
  const i = key.lastIndexOf('#');
  if (i < 0) return undefined;
  const idx = Number(key.slice(i + 1));
  const lesson = lessons.find((l) => l.id === key.slice(0, i));
  return lesson?.steps[idx]?.type;
}

/** True when every lesson with num in [from, to] exists in `lessons` and is complete. */
function allDone(doc: ProgressDoc, lessons: readonly ProgLesson[], from: number, to: number): boolean {
  const group = lessons.filter((l) => l.num >= from && l.num <= to);
  if (group.length === 0) return false;
  const done = completedIds(doc);
  return group.every((l) => done.has(l.id));
}

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  {
    id: 'first-spark',
    nameKey: 'achievements.firstSpark.name',
    conditionKey: 'achievements.firstSpark.condition',
    predicate: (doc) => doc.events.some((e) => e.k === 'step'),
  },
  {
    id: 'first-circuit',
    nameKey: 'achievements.firstCircuit.name',
    conditionKey: 'achievements.firstCircuit.condition',
    predicate: (doc, lessons) => doc.events.some((e) => e.k === 'step' && stepKeyType(e.key, lessons) === 'wire'),
  },
  {
    id: 'led-master',
    nameKey: 'achievements.ledMaster.name',
    conditionKey: 'achievements.ledMaster.condition',
    predicate: (doc, lessons) => allDone(doc, lessons, 1, 10),
  },
  {
    id: 'debug-detective',
    nameKey: 'achievements.debugDetective.name',
    conditionKey: 'achievements.debugDetective.condition',
    predicate: (doc, lessons) => allDone(doc, lessons, 48, 48),
  },
  {
    id: 'sensor-explorer',
    nameKey: 'achievements.sensorExplorer.name',
    conditionKey: 'achievements.sensorExplorer.condition',
    predicate: (doc, lessons) => allDone(doc, lessons, 31, 40),
  },
  {
    id: 'arduino-architect',
    nameKey: 'achievements.arduinoArchitect.name',
    conditionKey: 'achievements.arduinoArchitect.condition',
    predicate: (doc, lessons) => lessons.length > 0 && allDone(doc, lessons, -Infinity, Infinity),
  },
];

/** Ids of earned achievements, in definition order. */
export function earnedAchievements(doc: ProgressDoc, lessons: readonly ProgLesson[]): AchievementId[] {
  return ACHIEVEMENTS.filter((a) => a.predicate(doc, lessons)).map((a) => a.id);
}

/** Achievements earned in `after` but not in `before`. */
export function newlyEarned(before: ProgressDoc, after: ProgressDoc, lessons: readonly ProgLesson[]): AchievementId[] {
  const had = new Set(earnedAchievements(before, lessons));
  return earnedAchievements(after, lessons).filter((id) => !had.has(id));
}

export interface EarnedAt {
  /** ISO date of the event that satisfied the achievement; null when that event was imported. */
  at: string | null;
  /** True when the satisfying event came from a migration, so the real date is unknown. */
  imported: boolean;
}

/**
 * For each earned achievement, the date of the earliest event (in recorded order) after which its
 * predicate holds. Dates are always real event dates; never fabricated.
 */
export function earnedAt(doc: ProgressDoc, lessons: readonly ProgLesson[]): Partial<Record<AchievementId, EarnedAt>> {
  const out: Partial<Record<AchievementId, EarnedAt>> = {};
  const pending = new Set(earnedAchievements(doc, lessons));
  if (pending.size === 0) return out;
  const prefix: ProgressDoc = { ...doc, events: [] };
  const events: ProgressEvent[] = [];
  for (const e of doc.events) {
    events.push(e);
    prefix.events = events;
    for (const a of ACHIEVEMENTS) {
      if (!pending.has(a.id) || !a.predicate(prefix, lessons)) continue;
      pending.delete(a.id);
      const imported = isImported(e);
      out[a.id] = { at: imported ? null : e.at, imported };
    }
    if (pending.size === 0) break;
  }
  return out;
}

// ---------------------------------------------------------------- XP history

export interface XpEntry {
  kind: 'step' | 'quiz' | 'lesson';
  /** Event key, e.g. `l2#1` or `l2`. */
  key: string;
  amount: number;
  /** i18n key describing the entry. */
  labelKey: string;
  /** ISO date of the real event; null for imported events. */
  at: string | null;
  imported: boolean;
}

/** One entry per unique event (first wins), in recorded order. Amounts match core `xp()`. */
export function xpHistory(doc: ProgressDoc): XpEntry[] {
  const seen = new Set<string>();
  const out: XpEntry[] = [];
  for (const e of doc.events) {
    const id = `${e.k}:${e.key}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const imported = isImported(e);
    const at = imported ? null : e.at;
    if (e.k === 'step') {
      out.push({
        kind: 'step',
        key: e.key,
        amount: e.assisted ? 2 : 5,
        labelKey: e.assisted ? 'gamification.xp.stepAssisted' : 'gamification.xp.step',
        at,
        imported,
      });
    } else if (e.k === 'quiz') {
      out.push({ kind: 'quiz', key: e.key, amount: 10, labelKey: 'gamification.xp.quiz', at, imported });
    } else {
      out.push({ kind: 'lesson', key: e.key, amount: 20, labelKey: 'gamification.xp.topic', at, imported });
    }
  }
  return out;
}

// ---------------------------------------------------------------- modules and certificate

export interface ModuleCompletion {
  level: number;
  done: number;
  total: number;
  /** done / total in [0, 1]. */
  fraction: number;
}

export function moduleCompletion(doc: ProgressDoc, lessons: readonly ProgLesson[]): ModuleCompletion[] {
  const done = completedIds(doc);
  const levels = [...new Set(lessons.map((l) => l.level))].sort((a, b) => a - b);
  return levels.map((level) => {
    const group = lessons.filter((l) => l.level === level);
    const n = group.filter((l) => done.has(l.id)).length;
    return { level, done: n, total: group.length, fraction: group.length ? n / group.length : 0 };
  });
}

export interface CertificateEligibility {
  eligible: boolean;
  completed: number;
  total: number;
  /** Topic ids still to complete. */
  remaining: string[];
  /** ISO date of the latest real (non-imported) topic completion; null when eligible but every completion was imported. */
  completedAt: string | null;
  /** False when eligible but the real date is unknown (imported progress only). */
  dateKnown: boolean;
}

export function certificateEligibility(doc: ProgressDoc, lessons: readonly ProgLesson[]): CertificateEligibility {
  const done = completedIds(doc);
  const remaining = lessons.filter((l) => !done.has(l.id)).map((l) => l.id);
  const eligible = lessons.length > 0 && remaining.length === 0;
  let latest: number | null = null;
  let completedAt: string | null = null;
  if (eligible) {
    const ids = new Set(lessons.map((l) => l.id));
    for (const e of doc.events) {
      if (e.k !== 'lesson' || isImported(e) || !ids.has(e.key)) continue;
      const t = new Date(e.at).getTime();
      if (Number.isNaN(t)) continue;
      if (latest === null || t > latest) {
        latest = t;
        completedAt = e.at;
      }
    }
  }
  return {
    eligible,
    completed: lessons.length - remaining.length,
    total: lessons.length,
    remaining,
    completedAt,
    dateKnown: eligible && completedAt !== null,
  };
}
