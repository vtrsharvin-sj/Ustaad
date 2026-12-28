import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { addEvent } from '../../ustaad/core/progression';
import {
  ACHIEVEMENTS,
  earnedAchievements,
  earnedAt,
  mastery,
  newlyEarned,
  SKILL_IDS,
  type AchievementId,
} from '../../ustaad/core/gamification';
import { LESSONS } from '../../ustaad/lessons';
import type { ProgressDoc, ProgressEvent } from '../../ustaad/services/storage/types';

const emptyDoc = (): ProgressDoc => ({
  schema: 2,
  events: [],
  unlockedLevels: [1],
  profile: { experience: 'beginner', preference: 'text' },
  weeklyGoal: 3,
});

const ALL_IDS = LESSONS.map((l) => l.id);
const idsInRange = (from: number, to: number) => LESSONS.filter((l) => l.num >= from && l.num <= to).map((l) => l.id);

const arbAt = fc.integer({ min: 0, max: 3650 }).map((d) => new Date(Date.UTC(2025, 0, 1 + d)).toISOString());
const arbLessonId = fc.constantFrom(...ALL_IDS);
const arbStepKey = fc
  .tuple(fc.oneof(arbLessonId, fc.constant('unknown-lesson')), fc.integer({ min: 0, max: 8 }))
  .map(([l, n]) => `${l}#${n}` as `${string}#${number}`);

const arbLessonEvent: fc.Arbitrary<ProgressEvent> = fc.oneof(
  fc.record({ k: fc.constant('lesson' as const), key: arbLessonId, at: arbAt }),
  fc.record({ k: fc.constant('lesson' as const), key: arbLessonId, at: arbAt, imported: fc.constant(true as const) }),
);
const arbEvent: fc.Arbitrary<ProgressEvent> = fc.oneof(
  fc.record({ k: fc.constant('step' as const), key: arbStepKey, at: arbAt, assisted: fc.boolean() }),
  fc.record({ k: fc.constant('quiz' as const), key: arbStepKey, at: arbAt }),
  arbLessonEvent,
);
const arbRandomEvents = fc.array(arbEvent, { maxLength: 40 });

// Targeted: complete whole ranges (some imported), then shuffle in noise.
const arbTargeted = fc
  .tuple(
    fc.constantFrom<[number, number]>([1, 10], [31, 40], [48, 48], [1, 50]),
    fc.boolean(),
    fc.array(arbAt, { minLength: 50, maxLength: 50 }),
    fc.boolean(),
    arbRandomEvents,
  )
  .map(([[from, to], dropOne, dates, imported, noise]) => {
    let ids = idsInRange(from, to);
    if (dropOne && ids.length > 0) ids = ids.slice(1);
    const evs: ProgressEvent[] = ids.map((key, i) =>
      imported ? { k: 'lesson', key, at: dates[i], imported: true } : { k: 'lesson', key, at: dates[i] },
    );
    return [...noise, ...evs];
  });
const arbEvents = fc.oneof(arbRandomEvents, arbTargeted);

const docOf = (events: ProgressEvent[]): ProgressDoc => ({ ...emptyDoc(), events });

// ---- independent reference
function stepType(key: string): string | undefined {
  const i = key.lastIndexOf('#');
  const l = LESSONS.find((x) => x.id === key.slice(0, i));
  return l?.steps[Number(key.slice(i + 1))]?.type;
}
function refEarned(events: ProgressEvent[]): AchievementId[] {
  const done = new Set(events.filter((e) => e.k === 'lesson').map((e) => e.key));
  const all = (ids: string[]) => ids.length > 0 && ids.every((id) => done.has(id));
  const out: AchievementId[] = [];
  if (events.some((e) => e.k === 'step')) out.push('first-spark');
  if (events.some((e) => e.k === 'step' && stepType(e.key) === 'wire')) out.push('first-circuit');
  if (all(idsInRange(1, 10))) out.push('led-master');
  if (all(idsInRange(48, 48))) out.push('debug-detective');
  if (all(idsInRange(31, 40))) out.push('sensor-explorer');
  if (all(ALL_IDS)) out.push('arduino-architect');
  return out;
}

describe('Feature: ustaad-learning-platform, Property 26: Achievements and mastery follow their definitions', () => {
  it('the lesson data has the 50 lessons the reference relies on', () => {
    expect(ALL_IDS.length).toBe(50);
    expect(idsInRange(48, 48).length).toBe(1);
    expect(ACHIEVEMENTS.length).toBe(6);
  });

  it('earned set equals the reference predicates', () => {
    // **Validates: Requirements 19.3, 19.7**
    fc.assert(
      fc.property(arbEvents, (events) => {
        expect([...earnedAchievements(docOf(events), LESSONS)].sort()).toEqual(refEarned(events).sort());
      }),
      { numRuns: 100 },
    );
  });

  it('appending events never removes an earned achievement, and newlyEarned is the difference', () => {
    // **Validates: Requirements 19.3, 19.7**
    fc.assert(
      fc.property(arbEvents, arbEvents, (first, more) => {
        let doc = docOf([]);
        for (const e of first) doc = addEvent(doc, e);
        const before = doc;
        for (const e of more) doc = addEvent(doc, e);
        const b = earnedAchievements(before, LESSONS);
        const a = earnedAchievements(doc, LESSONS);
        for (const id of b) expect(a).toContain(id);
        expect([...newlyEarned(before, doc, LESSONS)].sort()).toEqual(a.filter((id) => !b.includes(id)).sort());
        expect(newlyEarned(doc, doc, LESSONS)).toEqual([]);
      }),
      { numRuns: 100 },
    );
  });

  it('earnedAt uses the real date of the event that first satisfied it, null when imported', () => {
    // **Validates: Requirements 19.3, 19.7**
    fc.assert(
      fc.property(arbEvents, (events) => {
        const doc = docOf(events);
        const got = earnedAt(doc, LESSONS);
        const earned = earnedAchievements(doc, LESSONS);
        expect(Object.keys(got).sort()).toEqual([...earned].sort());
        for (const id of earned) {
          // reference: first prefix where the reference predicate holds
          let idx = -1;
          for (let i = 1; i <= events.length && idx < 0; i++) {
            if (refEarned(events.slice(0, i)).includes(id)) idx = i - 1;
          }
          expect(idx).toBeGreaterThanOrEqual(0);
          const ev = events[idx];
          const imported = ev.k === 'lesson' && ev.imported === true;
          const entry = got[id]!;
          expect(entry.imported).toBe(imported);
          if (imported) expect(entry.at).toBeNull();
          else {
            expect(entry.at).toBe(ev.at);
            expect(events.some((e) => e.at === entry.at && !(e.k === 'lesson' && e.imported))).toBe(true);
          }
        }
      }),
      { numRuns: 100 },
    );
  });

  it('mastery is completed tagged / tagged in [0, 1], only for skills with a tagged topic', () => {
    // **Validates: Requirements 19.3, 19.7**
    fc.assert(
      fc.property(arbEvents, (events) => {
        const doc = docOf(events);
        const done = new Set(events.filter((e) => e.k === 'lesson').map((e) => e.key));
        const got = mastery(doc, LESSONS);
        for (const s of SKILL_IDS) {
          const tagged = LESSONS.filter((l) => l.skills.includes(s));
          if (tagged.length === 0) {
            expect(s in got).toBe(false);
            continue;
          }
          const expected = tagged.filter((l) => done.has(l.id)).length / tagged.length;
          expect(got[s]).toBeCloseTo(expected, 12);
          expect(got[s]!).toBeGreaterThanOrEqual(0);
          expect(got[s]!).toBeLessThanOrEqual(1);
        }
      }),
      { numRuns: 100 },
    );
  });
});
