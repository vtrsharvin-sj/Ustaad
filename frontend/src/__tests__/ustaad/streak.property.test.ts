import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { streak, longestStreak, weeklyCount, weekStart, weeklyGoalProgress } from '../../ustaad/core/gamification';
import type { ProgressDoc, ProgressEvent } from '../../ustaad/services/storage/types';

// Feature: ustaad-learning-platform, Property 25: Streak and weekly goal match reference definitions
// **Validates: Requirements 19.1, 19.2**
//
// Timestamps are built from LOCAL components (`new Date(y, m, d, h, mi).toISOString()`), so the
// property holds in whatever time zone the test runs in. Anchors sit near DST changes
// (March / November) and month and year boundaries.
//
// Decisions documented by this test:
// - Future-dated step events count: a latest day after today is not "before yesterday", so the
//   streak is not zeroed. Future-dated lesson events fall outside the current week unless they
//   are still inside it.
// - Imported lesson events are excluded from the weekly count. Only `step` events feed streaks.

interface Stamp {
  y: number;
  m: number;
  d: number;
  h: number;
  mi: number;
}

const ANCHORS: ReadonlyArray<[number, number, number]> = [
  [2025, 2, 9], // US spring-forward week
  [2025, 2, 30], // EU spring-forward week
  [2025, 9, 26], // EU fall-back week
  [2025, 10, 2], // US fall-back week
  [2024, 11, 28], // year boundary
  [2025, 0, 31], // month boundary
  [2024, 1, 27], // leap day
  [2025, 5, 15],
];

const arbAnchor = fc.constantFrom(...ANCHORS);
const arbStamp = (anchor: [number, number, number]): fc.Arbitrary<Stamp> =>
  fc
    .record({ off: fc.integer({ min: -25, max: 25 }), h: fc.integer({ min: 0, max: 23 }), mi: fc.integer({ min: 0, max: 59 }) })
    .map(({ off, h, mi }) => {
      const d = new Date(anchor[0], anchor[1], anchor[2] + off, h, mi);
      return { y: d.getFullYear(), m: d.getMonth(), d: d.getDate(), h, mi };
    });

const toIso = (s: Stamp) => new Date(s.y, s.m, s.d, s.h, s.mi).toISOString();
const dayKey = (y: number, m: number, d: number) => {
  const n = new Date(y, m, d); // normalises overflow
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
};

interface Scenario {
  steps: Stamp[];
  lessons: { key: string; at: Stamp; imported: boolean }[];
  now: Stamp;
  goal: number;
}

const arbScenario: fc.Arbitrary<Scenario> = arbAnchor.chain((anchor) =>
  fc.record({
    steps: fc.array(arbStamp(anchor), { maxLength: 40 }),
    lessons: fc.array(
      fc.record({ key: fc.constantFrom('l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'l7', 'l8'), at: arbStamp(anchor), imported: fc.boolean() }),
      { maxLength: 30 },
    ),
    now: arbStamp(anchor),
    goal: fc.integer({ min: 1, max: 10 }),
  }),
);

function docOf(sc: Scenario): ProgressDoc {
  const events: ProgressEvent[] = [
    ...sc.steps.map((s, i): ProgressEvent => ({ k: 'step', key: `l1#${i % 5}` as `${string}#${number}`, at: toIso(s), assisted: false })),
    ...sc.lessons.map((l): ProgressEvent => (l.imported ? { k: 'lesson', key: l.key, at: toIso(l.at), imported: true } : { k: 'lesson', key: l.key, at: toIso(l.at) })),
  ];
  return {
    schema: 2,
    events,
    unlockedLevels: [1],
    profile: { experience: 'beginner', preference: 'text' },
    weeklyGoal: sc.goal,
  };
}

// ---- reference model ----
function refDays(sc: Scenario): Set<string> {
  return new Set(sc.steps.map((s) => dayKey(s.y, s.m, s.d)));
}
function refStreak(sc: Scenario): number {
  const days = refDays(sc);
  if (days.size === 0) return 0;
  const latest = [...days].sort().at(-1)!;
  if (latest < dayKey(sc.now.y, sc.now.m, sc.now.d - 1)) return 0;
  const [ly, lm, ld] = latest.split('-').map(Number);
  let run = 0;
  while (days.has(dayKey(ly, lm - 1, ld - run))) run++;
  return run;
}
function refLongest(sc: Scenario): number {
  const days = refDays(sc);
  let best = 0;
  for (const k of days) {
    const [y, m, d] = k.split('-').map(Number);
    if (days.has(dayKey(y, m - 1, d - 1))) continue; // not a run start
    let run = 0;
    while (days.has(dayKey(y, m - 1, d + run))) run++;
    best = Math.max(best, run);
  }
  return best;
}
function refWeekly(sc: Scenario): number {
  const nowDate = new Date(sc.now.y, sc.now.m, sc.now.d);
  const sinceMonday = (nowDate.getDay() + 6) % 7;
  const week = new Set<string>();
  for (let i = 0; i < 7; i++) week.add(dayKey(sc.now.y, sc.now.m, sc.now.d - sinceMonday + i));
  const keys = new Set<string>();
  for (const l of sc.lessons) {
    if (l.imported) continue;
    if (week.has(dayKey(l.at.y, l.at.m, l.at.d))) keys.add(l.key);
  }
  return keys.size;
}

const nowOf = (sc: Scenario) => new Date(sc.now.y, sc.now.m, sc.now.d, sc.now.h, sc.now.mi);

describe('Property 25: Streak and weekly goal match reference definitions', () => {
  it('streak equals the reference consecutive-day run (0 when latest day is before yesterday)', () => {
    fc.assert(
      fc.property(arbScenario, (sc) => {
        expect(streak(docOf(sc), nowOf(sc))).toBe(refStreak(sc));
      }),
      { numRuns: 200 },
    );
  });

  it('longestStreak equals the reference longest run and never trails the current streak', () => {
    fc.assert(
      fc.property(arbScenario, (sc) => {
        const doc = docOf(sc);
        expect(longestStreak(doc)).toBe(refLongest(sc));
        expect(longestStreak(doc)).toBeGreaterThanOrEqual(streak(doc, nowOf(sc)));
      }),
      { numRuns: 200 },
    );
  });

  it('weeklyCount equals distinct non-imported lesson events in now\'s Monday-to-Sunday week', () => {
    fc.assert(
      fc.property(arbScenario, (sc) => {
        const doc = docOf(sc);
        expect(weeklyCount(doc, nowOf(sc))).toBe(refWeekly(sc));
        const p = weeklyGoalProgress(doc, nowOf(sc));
        expect(p.count).toBe(refWeekly(sc));
        expect(p.fraction).toBe(Math.min(1, p.count / sc.goal));
        expect(p.met).toBe(p.count >= sc.goal);
      }),
      { numRuns: 200 },
    );
  });

  it('weekStart is the local Monday 00:00 on or before now, within 6 days', () => {
    fc.assert(
      fc.property(arbScenario, (sc) => {
        const now = nowOf(sc);
        const ws = weekStart(now);
        expect(ws.getDay()).toBe(1);
        expect([ws.getHours(), ws.getMinutes(), ws.getSeconds()]).toEqual([0, 0, 0]);
        const dayDiff = Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(ws.getFullYear(), ws.getMonth(), ws.getDate())) / 86_400_000);
        expect(dayDiff).toBeGreaterThanOrEqual(0);
        expect(dayDiff).toBeLessThanOrEqual(6);
      }),
      { numRuns: 100 },
    );
  });

  it('imported lesson events never change the streak or weekly count', () => {
    fc.assert(
      fc.property(arbScenario, (sc) => {
        const without: Scenario = { ...sc, lessons: sc.lessons.filter((l) => !l.imported) };
        const a = docOf(sc);
        const b = docOf(without);
        const now = nowOf(sc);
        expect(streak(a, now)).toBe(streak(b, now));
        expect(weeklyCount(a, now)).toBe(weeklyCount(b, now));
      }),
      { numRuns: 100 },
    );
  });

  it('unit: several events on one day count once; a gap day resets the run', () => {
    const now = new Date(2025, 2, 10, 12, 0);
    const mk = (d: number, h: number): ProgressEvent => ({ k: 'step', key: 'l1#0', at: new Date(2025, 2, d, h).toISOString(), assisted: false });
    const doc: ProgressDoc = {
      schema: 2,
      events: [mk(7, 9), mk(9, 1), mk(9, 23), mk(10, 8)],
      unlockedLevels: [1],
      profile: { experience: 'beginner', preference: 'text' },
      weeklyGoal: 3,
    };
    expect(streak(doc, now)).toBe(2);
    expect(longestStreak(doc)).toBe(2);
    expect(streak(doc, new Date(2025, 2, 12))).toBe(0);
  });
});
