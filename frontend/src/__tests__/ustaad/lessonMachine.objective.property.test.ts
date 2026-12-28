import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import {
  initialLessonState,
  reduce,
  type LessonEvent,
  type LessonState,
} from '../../ustaad/core/lessonMachine';
import type { StepType } from '../../ustaad/core/types';

// Feature: ustaad-learning-platform, Property 3: Practical steps complete only through their objective
// **Validates: Requirements 3.1, 3.4, 3.5, 3.6, 3.7, 3.8**
// Explain steps complete only through an explicit acknowledge; visiting never completes anything.

const arbTypes = fc.array(fc.constantFrom<StepType>('explain', 'wire', 'code', 'run', 'quiz'), {
  minLength: 1,
  maxLength: 8,
});

const arbEvent = (n: number): fc.Arbitrary<LessonEvent> =>
  fc.oneof(
    fc.integer({ min: -1, max: n }).map((step) => ({ t: 'goto', step }) as LessonEvent),
    fc.boolean().map((complete) => ({ t: 'circuitStatus', complete }) as LessonEvent),
    fc.boolean().map((ok) => ({ t: 'compiled', ok }) as LessonEvent),
    fc.constant({ t: 'runStarted' } as LessonEvent),
    fc.constant({ t: 'acknowledge' } as LessonEvent),
    fc.boolean().map((correct) => ({ t: 'quizGraded', correct }) as LessonEvent),
    fc.constant({ t: 'solutionRevealed' } as LessonEvent),
    fc.constant({ t: 'hintRequested' } as LessonEvent),
  );

describe('Property 3: Practical steps complete only through their objective', () => {
  it('done flags match a reference tracker of objective events', () => {
    fc.assert(
      fc.property(
        arbTypes.chain((types) =>
          fc.record({
            types: fc.constant(types),
            events: fc.array(arbEvent(types.length), { maxLength: 60 }),
          }),
        ),
        ({ types, events }) => {
          let state: LessonState = reduce(initialLessonState, {
            t: 'start',
            lessonId: 'lx',
            requestId: 1,
            stepTypes: types,
          }).state;
          state = reduce(state, { t: 'loaded', requestId: 1 }).state;

          // Reference model
          let cur = 0;
          let lastCompileOk = false;
          const ref = types.map(() => false);

          for (const e of events) {
            state = reduce(state, e).state;
            const t = types[cur];
            switch (e.t) {
              case 'goto':
                if (e.step >= 0 && e.step < types.length &&
                    (e.step <= cur || ref.slice(0, e.step).every(Boolean))) {
                  cur = e.step;
                }
                break;
              case 'acknowledge':
                if (t === 'explain') ref[cur] = true;
                break;
              case 'circuitStatus':
                if (e.complete && t === 'wire') ref[cur] = true;
                break;
              case 'compiled':
                lastCompileOk = e.ok;
                if (e.ok && t === 'code') ref[cur] = true;
                break;
              case 'runStarted':
                if (t === 'run' && lastCompileOk) ref[cur] = true;
                break;
              case 'quizGraded':
                if (e.correct && t === 'quiz') ref[cur] = true;
                break;
              default:
                break;
            }
            if (state.step !== cur) return false;
          }

          if (JSON.stringify(state.done) !== JSON.stringify(ref)) return false;
          // assisted only on done steps; lesson complete iff all steps done
          if (state.assisted.some((a, i) => a && !state.done[i])) return false;
          if (state.lessonComplete !== state.done.every(Boolean)) return false;
          return true;
        },
      ),
      { numRuns: 200 },
    );
  });
});
