import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { assertProperty } from './setup';
import { LESSONS } from '../../ustaad/lessons';
import { isLevelUnlocked, lessonState, type LessonState } from '../../ustaad/core/progression';
import type { ProgressDoc, ProgressEvent } from '../../ustaad/services/storage/types';

const AT = '2025-01-15T10:00:00.000Z';
const ids = LESSONS.map((l) => l.id);

const arbLessonEvent = fc
  .constantFrom(...ids)
  .map((key): ProgressEvent => ({ k: 'lesson', key, at: AT }));
const arbStepEvent = fc
  .tuple(fc.constantFrom(...ids), fc.nat(5), fc.boolean())
  .map(([id, n, assisted]): ProgressEvent => ({ k: 'step', key: `${id}#${n}`, at: AT, assisted }));

const arbDoc: fc.Arbitrary<ProgressDoc> = fc.record({
  schema: fc.constant(2 as const),
  events: fc.oneof(
    fc.array(fc.oneof(arbLessonEvent, arbStepEvent), { maxLength: 60 }),
    // Dense sets of completed lessons, so level unlocks are actually exercised.
    fc.subarray(ids).map((s) => s.map((key): ProgressEvent => ({ k: 'lesson', key, at: AT }))),
  ),
  unlockedLevels: fc.subarray([1, 2, 3, 4, 5]),
  profile: fc.constant({ experience: 'beginner' as const, preference: 'text' as const }),
  weeklyGoal: fc.integer({ min: 1, max: 10 }),
});

const arbLast = fc.option(
  fc.record({ id: fc.oneof(fc.constantFrom(...ids), fc.constant('nope')), step: fc.nat(5) }),
  { nil: null },
);

describe('lesson states', () => {
  it('has 50 real lessons', () => {
    expect(LESSONS).toHaveLength(50);
  });

  // Feature: ustaad-learning-platform, Property 7: Lesson states form a partition
  // **Validates: Requirements 6.6**
  it('Feature: ustaad-learning-platform, Property 7: Lesson states form a partition', () => {
    assertProperty(
      fc.property(arbDoc, arbLast, fc.boolean(), (doc, last, teacherMode) => {
        const done = new Set(doc.events.filter((e) => e.k === 'lesson').map((e) => e.key));
        const valid: LessonState[] = ['completed', 'active', 'available', 'locked'];
        for (const lesson of LESSONS) {
          const s = lessonState(lesson, doc, LESSONS, last, { teacherMode });
          const completed = done.has(lesson.id);
          const unlocked = isLevelUnlocked(lesson.level, doc, LESSONS, { teacherMode }) && (teacherMode || LESSONS.every(x => x.num >= lesson.num || done.has(x.id)));
          const isLast = last?.id === lesson.id;
          // Exactly one state.
          expect(valid).toContain(s);
          expect(s === 'completed').toBe(completed && unlocked);
          expect(s === 'locked').toBe(!unlocked);
          expect(s === 'active').toBe(isLast && !completed && unlocked);
          expect(s === 'available').toBe(!completed && unlocked && !isLast);
          if (teacherMode) expect(s).not.toBe('locked');
        }
      }),
    );
  });
});
