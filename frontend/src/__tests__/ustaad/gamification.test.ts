// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { LESSONS } from '../../ustaad/lessons';
import {
  ACHIEVEMENTS,
  certificateEligibility,
  earnedAchievements,
  earnedAt,
  longestStreak,
  mastery,
  moduleCompletion,
  newlyEarned,
  streak,
  weeklyCount,
  weeklyGoalProgress,
  xpHistory,
} from '../../ustaad/core/gamification';
import { streak as progStreak, xp } from '../../ustaad/core/progression';
import { createProgressStore, type Award } from '../../ustaad/services/progressStore';
import { createMemoryRepos } from '../../ustaad/services/storage/memoryRepo';
import { defaultProgressDoc } from '../../ustaad/services/storage/migrations';
import type { ProgressDoc, ProgressEvent } from '../../ustaad/services/storage/types';

const doc = (events: ProgressEvent[], extra: Partial<ProgressDoc> = {}): ProgressDoc => ({
  ...defaultProgressDoc(),
  events,
  ...extra,
});
const step = (key: string, at: string, assisted = false): ProgressEvent => ({
  k: 'step',
  key: key as `${string}#${number}`,
  at,
  assisted,
});
const lesson = (key: string, at: string, imported?: true): ProgressEvent =>
  imported ? { k: 'lesson', key, at, imported } : { k: 'lesson', key, at };
const lessonEvents = (from: number, to: number, at: string): ProgressEvent[] =>
  LESSONS.filter((l) => l.num >= from && l.num <= to).map((l) => lesson(l.id, at));

const firstOf = (type: string) => {
  for (const l of LESSONS) {
    const i = l.steps.findIndex((s) => s.type === type);
    if (i >= 0) return `${l.id}#${i}`;
  }
  throw new Error('no step of type ' + type);
};
const NOW = new Date(2026, 2, 4, 10, 0, 0); // Wed 4 Mar 2026, local

describe('streak and weekly goal', () => {
  it('counts consecutive local days of step events and is shared with progression', () => {
    const d = doc([step('l1#0', new Date(2026, 2, 2, 9).toISOString()), step('l1#1', new Date(2026, 2, 3, 22).toISOString()), step('l1#2', new Date(2026, 2, 4, 8).toISOString())]);
    expect(streak(d, NOW)).toBe(3);
    expect(progStreak(d, NOW)).toBe(3);
    expect(longestStreak(d)).toBe(3);
  });
  it('is 0 when the latest day is before yesterday, and longestStreak survives', () => {
    const d = doc([step('l1#0', new Date(2026, 1, 20, 9).toISOString()), step('l1#1', new Date(2026, 1, 21, 9).toISOString())]);
    expect(streak(d, NOW)).toBe(0);
    expect(longestStreak(d)).toBe(2);
  });
  it('imported lesson events never count for streak or weekly count', () => {
    const at = NOW.toISOString();
    const d = doc([lesson('l1', at, true), lesson('l2', at, true)]);
    expect(streak(d, NOW)).toBe(0);
    expect(longestStreak(d)).toBe(0);
    expect(weeklyCount(d, NOW)).toBe(0);
  });
  it('weekly count uses the Monday-to-Sunday local week and distinct topics', () => {
    const d = doc(
      [
        lesson('l1', new Date(2026, 2, 1, 23, 59).toISOString()), // Sunday before: out
        lesson('l2', new Date(2026, 2, 2, 0, 0).toISOString()), // Monday 00:00: in
        lesson('l3', new Date(2026, 2, 8, 23, 59).toISOString()), // Sunday: in
        lesson('l4', new Date(2026, 2, 9, 0, 0).toISOString()), // next Monday: out
        lesson('l5', new Date(2026, 2, 3, 0, 0).toISOString(), true), // imported: out
      ],
      { weeklyGoal: 3 },
    );
    expect(weeklyCount(d, NOW)).toBe(2);
    const g = weeklyGoalProgress(d, NOW);
    expect(g).toMatchObject({ count: 2, goal: 3, met: false });
    expect(g.fraction).toBeCloseTo(2 / 3);
  });
});

describe('mastery', () => {
  it('is completed tagged / tagged per skill, within [0, 1]', () => {
    expect(mastery(doc([]), LESSONS).leds).toBe(0);
    const all = doc(LESSONS.map((l) => lesson(l.id, 'x', true)));
    const m = mastery(all, LESSONS);
    for (const v of Object.values(m)) expect(v).toBe(1);
    const some = mastery(doc([lesson('l1', '2026-03-01T00:00:00.000Z')]), LESSONS);
    for (const v of Object.values(some)) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });
});

describe('achievements', () => {
  it('has the six definitions with i18n keys', () => {
    expect(ACHIEVEMENTS.map((a) => a.id)).toEqual(['first-spark', 'first-circuit', 'led-master', 'debug-detective', 'sensor-explorer', 'arduino-architect']);
  });
  it('First Spark needs a step event; a lesson event alone does not', () => {
    expect(earnedAchievements(doc([lesson('l1', 'x', true)]), LESSONS)).not.toContain('first-spark');
    expect(earnedAchievements(doc([step('l1#0', '2026-03-01T00:00:00.000Z')]), LESSONS)).toContain('first-spark');
  });
  it('First Circuit requires a step event for a wire step', () => {
    const nonWire = firstOf('explain');
    const wire = firstOf('wire');
    const a = earnedAchievements(doc([step(nonWire, '2026-03-01T00:00:00.000Z')]), LESSONS);
    expect(a).toContain('first-spark');
    expect(a).not.toContain('first-circuit');
    expect(earnedAchievements(doc([step(wire, '2026-03-01T00:00:00.000Z')]), LESSONS)).toContain('first-circuit');
  });
  it('LED Master, Debug Detective, Sensor Explorer, Arduino Architect follow topic completion', () => {
    const at = '2026-03-01T00:00:00.000Z';
    expect(earnedAchievements(doc(lessonEvents(1, 9, at)), LESSONS)).not.toContain('led-master');
    expect(earnedAchievements(doc(lessonEvents(1, 10, at)), LESSONS)).toContain('led-master');
    expect(earnedAchievements(doc(lessonEvents(48, 48, at)), LESSONS)).toEqual(['debug-detective']);
    expect(earnedAchievements(doc(lessonEvents(31, 39, at)), LESSONS)).not.toContain('sensor-explorer');
    expect(earnedAchievements(doc(lessonEvents(31, 40, at)), LESSONS)).toContain('sensor-explorer');
    expect(earnedAchievements(doc(lessonEvents(1, 49, at)), LESSONS)).not.toContain('arduino-architect');
    expect(earnedAchievements(doc(lessonEvents(1, 50, at)), LESSONS)).toContain('arduino-architect');
    expect(earnedAchievements(doc([]), [])).toEqual([]);
  });
  it('newlyEarned is the diff of two documents', () => {
    const before = doc([]);
    const after = doc([step('l1#0', '2026-03-01T00:00:00.000Z')]);
    expect(newlyEarned(before, after, LESSONS)).toEqual(['first-spark']);
    expect(newlyEarned(after, after, LESSONS)).toEqual([]);
  });
  it('earnedAt equals the real date of the satisfying event, never fabricated', () => {
    const wire = firstOf('wire');
    const d = doc([
      step(firstOf('explain'), '2026-03-01T08:00:00.000Z'),
      step(wire, '2026-03-02T09:00:00.000Z'),
      ...lessonEvents(1, 9, '2026-03-02T10:00:00.000Z'),
      lesson('l10', '2026-03-03T11:00:00.000Z'),
      lesson('l11', '2026-03-09T11:00:00.000Z'),
    ]);
    const at = earnedAt(d, LESSONS);
    expect(at['first-spark']).toEqual({ at: '2026-03-01T08:00:00.000Z', imported: false });
    expect(at['first-circuit']).toEqual({ at: '2026-03-02T09:00:00.000Z', imported: false });
    expect(at['led-master']).toEqual({ at: '2026-03-03T11:00:00.000Z', imported: false });
    expect(at['debug-detective']).toBeUndefined();
    const eventDates = new Set(d.events.map((e) => e.at));
    for (const v of Object.values(at)) expect(eventDates.has(v!.at!)).toBe(true);
  });
  it('achievements satisfied by imported events have no date', () => {
    const d = doc(lessonEvents(1, 10, '2026-03-10T00:00:00.000Z').map((e) => ({ ...e, imported: true as const }) as ProgressEvent));
    const at = earnedAt(d, LESSONS);
    expect(at['led-master']).toEqual({ at: null, imported: true });
  });
});

describe('xpHistory, modules, certificate', () => {
  it('lists unique real events whose amounts sum to core xp()', () => {
    const d = doc([
      step('l1#0', '2026-03-01T00:00:00.000Z'),
      step('l1#0', '2026-03-02T00:00:00.000Z'),
      step('l1#1', '2026-03-01T00:00:00.000Z', true),
      { k: 'quiz', key: 'l1#3', at: '2026-03-01T00:00:00.000Z' },
      lesson('l1', '2026-03-01T00:00:00.000Z'),
      lesson('l2', '2026-03-05T00:00:00.000Z', true),
    ]);
    const h = xpHistory(d);
    expect(h).toHaveLength(5);
    expect(h.reduce((s, e) => s + e.amount, 0)).toBe(xp(d));
    expect(h[0].at).toBe('2026-03-01T00:00:00.000Z');
    expect(h[4]).toMatchObject({ imported: true, at: null });
  });
  it('moduleCompletion reports done/total per module', () => {
    const m = moduleCompletion(doc(lessonEvents(1, 4, 'x')), LESSONS);
    expect(m).toHaveLength(5);
    expect(m[0]).toMatchObject({ level: 1, done: 4, total: 10, fraction: 0.4 });
  });
  it('certificate needs all 50; date is the last real completion; imported-only has no date', () => {
    expect(certificateEligibility(doc(lessonEvents(1, 49, '2026-03-01T00:00:00.000Z')), LESSONS)).toMatchObject({ eligible: false, completed: 49, remaining: ['l50'] });
    const real = doc([...lessonEvents(1, 49, '2026-03-01T00:00:00.000Z'), lesson('l50', '2026-04-01T00:00:00.000Z')]);
    expect(certificateEligibility(real, LESSONS)).toMatchObject({ eligible: true, completedAt: '2026-04-01T00:00:00.000Z', dateKnown: true });
    const imported = doc(LESSONS.map((l) => lesson(l.id, '2026-04-01T00:00:00.000Z', true)));
    expect(certificateEligibility(imported, LESSONS)).toMatchObject({ eligible: true, completedAt: null, dateKnown: false });
  });
});

describe('progressStore achievement awards', () => {
  it('reports newly earned achievements once and persists them', async () => {
    const NOW_ISO = '2026-03-04T10:00:00.000Z';
    const s = createProgressStore({
      getRepos: async () => createMemoryRepos(),
      lessons: LESSONS,
      now: () => new Date(NOW_ISO),
      loadOptions: { storage: { getItem: () => null }, now: () => new Date(NOW_ISO) },
    });
    const seen: Award[] = [];
    s.onAward((a) => seen.push(a));
    const wire = firstOf('wire');
    const a1 = await s.recordEvents([{ k: 'step', key: firstOf('explain'), assisted: false }]);
    expect(a1.achievements).toEqual(['first-spark']);
    const a2 = await s.recordEvents([{ k: 'step', key: wire, assisted: false }]);
    expect(a2.achievements).toEqual(['first-circuit']);
    const a3 = await s.recordEvents([{ k: 'step', key: wire, assisted: false }]);
    expect(a3.achievements).toEqual([]);
    expect(seen.map((a) => a.achievements)).toEqual([['first-spark'], ['first-circuit']]);
    expect(earnedAchievements(s.getSnapshot().doc, LESSONS)).toEqual(['first-spark', 'first-circuit']);
  });
});
