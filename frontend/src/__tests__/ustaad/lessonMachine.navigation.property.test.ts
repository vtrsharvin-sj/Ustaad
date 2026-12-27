import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { reduce, initialLessonState, type LessonEvent, type LessonState } from '../../ustaad/core/lessonMachine';
import type { StepType } from '../../ustaad/core/types';

// Feature: ustaad-learning-platform, Property 4: Navigation never awards progress
// **Validates: Requirements 3.3, 3.8, 17.2**
//
// No step type completes by being visited: explain steps need an explicit acknowledge and
// practical steps need their objective. Loading, navigation, hint requests and wrong quiz
// answers must emit no progress events and leave done/assisted flags unchanged.

const allTypes: StepType[] = ['explain', 'wire', 'code', 'run', 'quiz'];

const arbNavEvent = (n: number): fc.Arbitrary<LessonEvent> =>
  fc.oneof(
    fc.record({ t: fc.constant('goto' as const), step: fc.integer({ min: -2, max: n + 2 }) }),
    fc.constant<LessonEvent>({ t: 'hintRequested' }),
    fc.constant<LessonEvent>({ t: 'quizGraded', correct: false }),
  );

describe('Property 4: Navigation never awards progress', () => {
  it('emits no progress events and leaves completion unchanged', () => {
    fc.assert(
      fc.property(
        fc
          .array(fc.constantFrom(...allTypes), { minLength: 1, maxLength: 8 })
          .chain((stepTypes) =>
            fc.tuple(
              fc.constant(stepTypes),
              fc.integer({ min: 0, max: stepTypes.length - 1 }),
              fc.array(arbNavEvent(stepTypes.length), { maxLength: 40 }),
            ),
          ),
        ([stepTypes, startStep, events]) => {
          let s: LessonState = reduce(initialLessonState, {
            t: 'start',
            lessonId: 'l1',
            requestId: 1,
            stepTypes,
            step: startStep,
          }).state;
          const loaded = reduce(s, { t: 'loaded', requestId: 1 });
          expect(loaded.emitted).toEqual([]);
          s = loaded.state;
          const doneBefore = s.done.slice();
          const assistedBefore = s.assisted.slice();
          for (const ev of events) {
            const r = reduce(s, ev);
            expect(r.emitted).toEqual([]);
            s = r.state;
          }
          expect(s.done).toEqual(doneBefore);
          expect(s.assisted).toEqual(assistedBefore);
          expect(s.lessonComplete).toBe(false);
        },
      ),
      { numRuns: 100 },
    );
  });
});
