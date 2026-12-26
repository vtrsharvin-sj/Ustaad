import { describe, expect, it } from 'vitest';
import {
  addEvent,
  completedLessonIds,
  eligibleLevels,
  isLevelUnlocked,
  lessonState,
  recommendedTarget,
  stats,
  streak,
  unlockedLevels,
  unlockRequirements,
  withUnlocks,
  xp,
} from '../../ustaad/core/progression';
import { estimateMinutes } from '../../ustaad/core/duration';
import { LESSONS } from '../../ustaad/lessons';
import type { ProgressDoc, ProgressEvent } from '../../ustaad/services/storage/types';

const empty = (): ProgressDoc => ({
  schema: 2,
  events: [],
  unlockedLevels: [1],
  profile: { experience: 'beginner', preference: 'text' },
  weeklyGoal: 3,
});
const AT = '2026-03-10T10:00:00.000Z';
const lessonEv = (id: string, extra: Partial<{ imported: true }> = {}): ProgressEvent => ({
  k: 'lesson', key: id, at: AT, ...extra,
});
const withLessons = (nums: number[], base = empty()): ProgressDoc =>
  nums.reduce((d, n) => addEvent(d, lessonEv(`l${n}`)), base);
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const NOW = new Date('2026-03-10T12:00:00');

describe('xp and addEvent', () => {
  it('awards 5/2/10/20 and is idempotent', () => {
    let d = empty();
    d = addEvent(d, { k: 'step', key: 'l1#0', at: AT, assisted: false });
    d = addEvent(d, { k: 'step', key: 'l1#1', at: AT, assisted: true });
    d = addEvent(d, { k: 'quiz', key: 'l1#2', at: AT });
    d = addEvent(d, lessonEv('l1'));
    expect(xp(d)).toBe(5 + 2 + 10 + 20);
    expect(addEvent(d, { k: 'step', key: 'l1#0', at: AT, assisted: true })).toBe(d);
    expect(addEvent(d, lessonEv('l1'))).toBe(d);
  });
  it('first occurrence wins for a repeated step key', () => {
    const d = { ...empty(), events: [
      { k: 'step', key: 'l1#0', at: AT, assisted: true },
      { k: 'step', key: 'l1#0', at: AT, assisted: false },
    ] as ProgressEvent[] };
    expect(xp(d)).toBe(2);
  });
});

describe('level unlocks', () => {
  it('level 1 only for empty progress', () => {
    expect(eligibleLevels(empty(), LESSONS)).toEqual([1]);
  });
  it.each([[1, 10], [2, 20], [3, 30], [4, 40]])('level %i needs 7 lessons plus challenge %i', (n, ch) => {
    const first = (n - 1) * 10 + 1;
    const six = range(first, first + 5);
    // 6 non-challenge + challenge = 7 completed with challenge -> unlocks
    expect(eligibleLevels(withLessons([...six, ch]), LESSONS)).toContain(n + 1);
    // 9 non-challenge lessons without challenge -> locked
    const nine = range(first, first + 8);
    expect(eligibleLevels(withLessons(nine), LESSONS)).not.toContain(n + 1);
    // 6 lessons incl. challenge -> locked (only 6)
    expect(eligibleLevels(withLessons([...range(first, first + 4), ch]), LESSONS)).not.toContain(n + 1);
  });
  it('level 5 challenge does not unlock anything beyond 5', () => {
    expect(Math.max(...eligibleLevels(withLessons(range(1, 50)), LESSONS))).toBe(5);
    expect(eligibleLevels(withLessons(range(41, 50)), LESSONS)).toEqual([1]);
  });
  it('keeps levels from a migrated v1 doc (sticky)', () => {
    const d = { ...empty(), unlockedLevels: [1, 2, 3], events: [lessonEv('l1', { imported: true })] };
    expect(unlockedLevels(d, LESSONS)).toEqual([1, 2, 3]);
    expect(withUnlocks(d, LESSONS)).toBe(d);
  });
  it('withUnlocks grows the stored set without shrinking', () => {
    const d = { ...withLessons([1, 2, 3, 4, 5, 6, 10]), unlockedLevels: [1, 4] };
    expect(withUnlocks(d, LESSONS).unlockedLevels).toEqual([1, 2, 4]);
  });
  it('teacher view unlocks all without touching the doc', () => {
    const d = empty();
    expect(isLevelUnlocked(3, d, LESSONS)).toBe(false);
    expect(isLevelUnlocked(3, d, LESSONS, { teacherMode: true })).toBe(true);
    expect(d.unlockedLevels).toEqual([1]);
  });
  it('unlockRequirements reports remaining conditions', () => {
    expect(unlockRequirements(1, empty(), LESSONS).satisfied).toBe(true);
    const r = unlockRequirements(2, withLessons([1, 2, 3]), LESSONS);
    expect(r).toMatchObject({ prevLevel: 1, lessonsNeeded: 4, challengeDone: false, challengeLessonId: 'l10', satisfied: false });
    const ok = unlockRequirements(2, withLessons([1, 2, 3, 4, 5, 6, 10]), LESSONS);
    expect(ok).toMatchObject({ lessonsNeeded: 0, challengeDone: true, satisfied: true });
  });
});

describe('lesson states and recommendation', () => {
  it('classifies states', () => {
    const d = withLessons([1]);
    const l = (n: number) => LESSONS.find((x) => x.num === n)!;
    expect(lessonState(l(1), d, LESSONS, null)).toBe('completed');
    expect(lessonState(l(2), d, LESSONS, { id: 'l2', step: 1 })).toBe('active');
    expect(lessonState(l(3), d, LESSONS, { id: 'l2', step: 1 })).toBe('available');
    expect(lessonState(l(11), d, LESSONS, null)).toBe('locked');
    expect(lessonState(l(11), d, LESSONS, null, { teacherMode: true })).toBe('available');
  });
  it('recommends saved lesson/step, else lowest incomplete unlocked, else null', () => {
    const d = withLessons([1]);
    expect(recommendedTarget(d, LESSONS, { id: 'l5', step: 2 })).toEqual({ lessonId: 'l5', step: 2 });
    expect(recommendedTarget(d, LESSONS, { id: 'l1', step: 2 })).toEqual({ lessonId: 'l2', step: 0 });
    expect(recommendedTarget(d, LESSONS, { id: 'l30', step: 0 })).toEqual({ lessonId: 'l2', step: 0 });
    const all = { ...withLessons(range(1, 50)), unlockedLevels: [1, 2, 3, 4, 5] };
    expect(recommendedTarget(all, LESSONS, null)).toBeNull();
  });
});

describe('stats and streak', () => {
  it('is zeroed for empty progress', () => {
    expect(stats(empty(), LESSONS, NOW)).toMatchObject({
      totalXp: 0, lessonsCompleted: 0, totalLessons: 50, overallProgress: 0, currentLevel: 1, streak: 0, skillsMastered: 0,
    });
  });
  it('derives from the doc', () => {
    const d = withLessons([1, 2]);
    const s = stats(d, LESSONS, NOW);
    expect(s.lessonsCompleted).toBe(2);
    expect(s.overallProgress).toBeCloseTo(2 / 50);
    expect(s.totalXp).toBe(40);
  });
  it('streak counts consecutive local days and ignores imported lesson events', () => {
    const step = (iso: string, i: number): ProgressEvent => ({ k: 'step', key: `l1#${i}`, at: iso, assisted: false });
    const d = { ...empty(), events: [
      step('2026-03-08T12:00:00', 0), step('2026-03-09T12:00:00', 1), step('2026-03-10T09:00:00', 2),
      lessonEv('l1', { imported: true }),
    ] };
    expect(streak(d, NOW)).toBe(3);
    expect(streak(d, new Date('2026-03-11T12:00:00'))).toBe(3); // latest is yesterday
    expect(streak(d, new Date('2026-03-12T12:00:00'))).toBe(0);
    expect(streak({ ...empty(), events: [lessonEv('l1', { imported: true })] }, NOW)).toBe(0);
  });
  it('completedLessonIds collects lesson keys', () => {
    expect([...completedLessonIds(withLessons([3, 4]))].sort()).toEqual(['l3', 'l4']);
  });
});

describe('estimateMinutes', () => {
  it('has a 3 minute floor and sums step bases', () => {
    expect(estimateMinutes({ steps: [{ type: 'explain', content: '' }] })).toBe(3);
    expect(estimateMinutes({ steps: [{ type: 'wire', content: '' }, { type: 'code', content: '' }, { type: 'run', content: '' }] })).toBe(9);
  });
  it('is >= 3 for every real lesson', () => {
    for (const l of LESSONS) expect(estimateMinutes(l)).toBeGreaterThanOrEqual(3);
  });
});
