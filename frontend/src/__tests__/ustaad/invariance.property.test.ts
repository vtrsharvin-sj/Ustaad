// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { createTeacherModeStore } from '../../ustaad/services/teacherMode';
import type { AccessPolicy } from '../../ustaad/services/accessPolicy';
import { setUstaadLanguage } from '../../ustaad/i18n/instance';
import { createMemoryProgressRepo } from '../../ustaad/services/storage/memoryRepo';
import type { ProgressDoc } from '../../ustaad/services/storage/types';
import { initialLessonState, reduce, type LessonEvent, type LessonState } from '../../ustaad/core/lessonMachine';
import type { StepType } from '../../ustaad/core/types';
import type { PrefLang } from '../../ustaad/services/storage/prefs';

const allow: AccessPolicy = { canUseTeacherMode: () => true };
const AT = '2025-01-15T10:00:00.000Z';

const arbKey = fc.tuple(fc.constantFrom('l1', 'l2', 'l7', 'l50'), fc.nat(9)).map(([l, n]) => `${l}#${n}` as `${string}#${number}`);
const arbEvent = fc.oneof(
  fc.record({ k: fc.constant('step' as const), key: arbKey, at: fc.constant(AT), assisted: fc.boolean() }),
  fc.record({ k: fc.constant('quiz' as const), key: arbKey, at: fc.constant(AT) }),
  fc.record({ k: fc.constant('lesson' as const), key: fc.constantFrom('l1', 'l2', 'l7', 'l50'), at: fc.constant(AT) }),
);
const arbDoc: fc.Arbitrary<ProgressDoc> = fc.record({
  schema: fc.constant(2 as const),
  events: fc.array(arbEvent, { maxLength: 20 }),
  unlockedLevels: fc.uniqueArray(fc.integer({ min: 1, max: 5 }), { maxLength: 5 }).map((a) => [1, ...a.filter((x) => x !== 1)]),
  profile: fc.record({
    experience: fc.constantFrom('beginner', 'some', 'programmer') as fc.Arbitrary<'beginner' | 'some' | 'programmer'>,
    preference: fc.constantFrom('text', 'voice', 'hands-on') as fc.Arbitrary<'text' | 'voice' | 'hands-on'>,
  }),
  weeklyGoal: fc.integer({ min: 1, max: 14 }),
}) as fc.Arbitrary<ProgressDoc>;

const arbStepTypes = fc.array(fc.constantFrom<StepType>('explain', 'wire', 'code', 'run', 'quiz'), { minLength: 1, maxLength: 6 });
const arbLessonEvent: fc.Arbitrary<LessonEvent> = fc.oneof(
  fc.record({ t: fc.constant('start' as const), lessonId: fc.constantFrom('l1', 'l2'), requestId: fc.nat(5), stepTypes: arbStepTypes }),
  fc.record({ t: fc.constant('loaded' as const), requestId: fc.nat(5) }),
  fc.record({ t: fc.constant('goto' as const), step: fc.nat(6) }),
  fc.record({ t: fc.constant('circuitStatus' as const), complete: fc.boolean() }),
  fc.record({ t: fc.constant('compiled' as const), ok: fc.boolean() }),
  fc.constant({ t: 'runStarted' as const }),
  fc.record({ t: fc.constant('quizGraded' as const), correct: fc.boolean() }),
  fc.constant({ t: 'solutionRevealed' as const }),
  fc.constant({ t: 'hintRequested' as const }),
);

type Op = { kind: 'teacher'; on: boolean } | { kind: 'lang'; lang: PrefLang };
const arbOp: fc.Arbitrary<Op> = fc.oneof(
  fc.record({ kind: fc.constant('teacher' as const), on: fc.boolean() }),
  fc.record({ kind: fc.constant('lang' as const), lang: fc.constantFrom<PrefLang>('en-IN', 'hi-IN', 'ta-IN') }),
);

describe('invariance property tests', () => {
  // Feature: ustaad-learning-platform, Property 10: Teacher mode and language changes do not alter progress or lesson state
  // **Validates: Requirements 7.7, 9.3**
  it('Property 10: Teacher mode and language changes do not alter progress or lesson state', async () => {
    await fc.assert(
      fc.asyncProperty(arbDoc, fc.array(arbLessonEvent, { maxLength: 25 }), fc.array(arbOp, { minLength: 1, maxLength: 12 }), async (doc, events, ops) => {
        const repo = createMemoryProgressRepo();
        await repo.put(doc);
        const lesson: LessonState = events.reduce((s, e) => reduce(s, e).state, initialLessonState);
        const lessonBefore = structuredClone(lesson);
        const teacher = createTeacherModeStore(allow, null);

        for (const op of ops) {
          if (op.kind === 'teacher') teacher.setTeacherMode(op.on);
          else await setUstaadLanguage(op.lang);
        }

        expect(await repo.get()).toEqual(doc);
        expect(lesson).toEqual(lessonBefore);
        expect({ step: lesson.step, lessonId: lesson.activeLessonId, done: lesson.done }).toEqual({
          step: lessonBefore.step,
          lessonId: lessonBefore.activeLessonId,
          done: lessonBefore.done,
        });
      }),
      { numRuns: 100 },
    );
  });
});
