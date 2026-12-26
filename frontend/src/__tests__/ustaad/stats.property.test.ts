import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { stats } from '../../ustaad/core/progression';
import { LESSONS } from '../../ustaad/lessons';
import type { ProgressDoc, ProgressEvent } from '../../ustaad/services/storage/types';

// Feature: ustaad-learning-platform, Property 6: Dashboard statistics derive only from progress
// **Validates: Requirements 6.3, 19.10**
//
// Note: lessonsCompleted counts only lesson ids present in the lessons array, so lesson
// events with unknown ids (generated here on purpose) are excluded from the expected count.

const ids = LESSONS.map((l) => l.id);
const idSet = new Set(ids);
const arbDate = fc
  .integer({ min: Date.UTC(2024, 0, 1), max: Date.UTC(2026, 11, 31) })
  .map((t) => new Date(t).toISOString());
const arbLessonKey = fc.oneof(
  { weight: 8, arbitrary: fc.constantFrom(...ids) },
  { weight: 2, arbitrary: fc.constantFrom('unknown-1', 'l999', 'ghost') },
);
const arbStepKey = fc
  .tuple(fc.constantFrom(...ids), fc.nat(5))
  .map(([id, n]) => `${id}#${n}` as `${string}#${number}`);
const arbEvent: fc.Arbitrary<ProgressEvent> = fc.oneof(
  fc.record({ k: fc.constant('step' as const), key: arbStepKey, at: arbDate, assisted: fc.boolean() }),
  fc.record({ k: fc.constant('quiz' as const), key: arbStepKey, at: arbDate }),
  fc.record({ k: fc.constant('lesson' as const), key: arbLessonKey, at: arbDate }),
);
const arbDoc: fc.Arbitrary<ProgressDoc> = fc.record({
  schema: fc.constant(2 as const),
  events: fc.array(arbEvent, { maxLength: 120 }),
  unlockedLevels: fc.subarray([1, 2, 3, 4, 5]).map((a) => [1, ...a.filter((x) => x !== 1)]),
  profile: fc.record({
    experience: fc.constantFrom('beginner' as const, 'some' as const, 'programmer' as const),
    preference: fc.constantFrom('text' as const, 'voice' as const, 'hands-on' as const),
  }),
  weeklyGoal: fc.integer({ min: 1, max: 10 }),
});
const arbNow = fc.integer({ min: Date.UTC(2024, 0, 1), max: Date.UTC(2027, 0, 1) }).map((t) => new Date(t));
const arbOpts = fc.record({
  teacherMode: fc.boolean(),
  lastLesson: fc.option(fc.record({ id: fc.constantFrom(...ids, 'nope'), step: fc.nat(6) }), { nil: null }),
});

describe('Property 6: Dashboard statistics derive only from progress', () => {
  it('counts distinct known lesson events, progress = completed/total, and is a function of the doc', () => {
    fc.assert(
      fc.property(arbDoc, arbNow, arbOpts, (doc, now, opts) => {
        const s = stats(doc, LESSONS, now, opts);
        const distinct = new Set(
          doc.events.filter((e) => e.k === 'lesson' && idSet.has(e.key)).map((e) => e.key),
        );
        expect(s.lessonsCompleted).toBe(distinct.size);
        expect(s.totalLessons).toBe(LESSONS.length);
        expect(s.overallProgress).toBe(distinct.size / LESSONS.length);

        const clone = structuredClone(doc);
        const s2 = stats(clone, LESSONS, new Date(now.getTime()), { ...opts, lastLesson: opts.lastLesson ? { ...opts.lastLesson } : null });
        expect(s2).toEqual(s);
      }),
      { numRuns: 100 },
    );
  });
});
