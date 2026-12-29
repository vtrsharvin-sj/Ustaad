import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { assertProperty } from './setup';
import { LESSONS } from '../../ustaad/lessons';
import { isLevelUnlocked, recommendedTarget } from '../../ustaad/core/progression';
import type { ProgressDoc, ProgressEvent } from '../../ustaad/services/storage/types';

const AT = '2025-01-15T10:00:00.000Z';
const ids = LESSONS.map((l) => l.id);

// Completed lessons: either a random subset, or whole levels (so higher levels get eligible).
const arbCompleted = fc.oneof(
  fc.subarray(ids),
  fc.subarray([1, 2, 3, 4], { minLength: 0 }).map((lv) => LESSONS.filter((l) => lv.includes(l.level)).map((l) => l.id)),
);
const arbExtraEvents: fc.Arbitrary<ProgressEvent[]> = fc.array(
  fc.oneof(
    fc.record({
      k: fc.constant('step' as const),
      key: fc.tuple(fc.constantFrom(...ids), fc.nat(9)).map(([l, n]) => `${l}#${n}` as `${string}#${number}`),
      at: fc.constant(AT),
      assisted: fc.boolean(),
    }),
    fc.record({
      k: fc.constant('quiz' as const),
      key: fc.tuple(fc.constantFrom(...ids), fc.nat(9)).map(([l, n]) => `${l}#${n}` as `${string}#${number}`),
      at: fc.constant(AT),
    }),
  ),
  { maxLength: 15 },
);
const arbDoc: fc.Arbitrary<ProgressDoc> = fc
  .tuple(
    arbCompleted,
    arbExtraEvents,
    fc.uniqueArray(fc.integer({ min: 1, max: 5 }), { maxLength: 5 }),
  )
  .map(([done, extra, levels]) => ({
    schema: 2 as const,
    events: [...extra, ...done.map((id) => ({ k: 'lesson' as const, key: id, at: AT }))],
    unlockedLevels: [1, ...levels.filter((x) => x !== 1)],
    profile: { experience: 'beginner' as const, preference: 'text' as const },
    weeklyGoal: 3,
  }));
const arbLast = fc.oneof(
  fc.constant(null),
  fc.record({ id: fc.constantFrom(...ids), step: fc.nat(8) }),
  fc.record({ id: fc.constant('unknown-lesson'), step: fc.nat(8) }),
);

describe('Feature: ustaad-learning-platform, Property 5: Continue Learning target', () => {
  it('matches the reference for any doc, last lesson and teacher mode', () => {
    assertProperty(
      fc.property(arbDoc, arbLast, fc.boolean(), (doc, last, teacherMode) => {
        const done = new Set(doc.events.filter((e) => e.k === 'lesson').map((e) => e.key));
        const ok = (l: (typeof LESSONS)[number]) => !done.has(l.id) && isLevelUnlocked(l.level, doc, LESSONS, { teacherMode });
        const saved = last ? LESSONS.find((l) => l.id === last.id) : undefined;
        let expected: { lessonId: string; step: number } | null;
        if (last && saved && ok(saved) && (teacherMode || LESSONS.every(x => x.num >= saved.num || done.has(x.id)))) expected = { lessonId: saved.id, step: last.step };
        else {
          const first = [...LESSONS].sort((a, b) => a.num - b.num).find(ok);
          expected = first ? { lessonId: first.id, step: 0 } : null;
        }
        expect(recommendedTarget(doc, LESSONS, last, { teacherMode })).toEqual(expected);
      }),
    );
  });
});
