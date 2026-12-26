import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { initialLessonState, reduce, type LessonEvent } from '../../ustaad/core/lessonMachine';
import type { StepType } from '../../ustaad/core/types';

const STEP_TYPES: StepType[] = ['explain', 'wire', 'code', 'run', 'quiz'];

/**
 * arbLessonEvents: starts with strictly increasing requestIds (random lesson ids),
 * interleaved with `loaded` events in arbitrary order, including stale and unknown ids.
 */
const arbLessonEvents: fc.Arbitrary<LessonEvent[]> = fc
  .array(
    fc.oneof(
      fc.record({
        kind: fc.constant('start' as const),
        lessonId: fc.constantFrom('l1', 'l2', 'l3', 'l4', 'l5'),
        gap: fc.integer({ min: 1, max: 3 }),
        stepTypes: fc.array(fc.constantFrom(...STEP_TYPES), { minLength: 1, maxLength: 6 }),
      }),
      fc.record({
        kind: fc.constant('loaded' as const),
        offset: fc.integer({ min: -3, max: 3 }),
        abs: fc.integer({ min: 0, max: 40 }),
        useAbs: fc.boolean(),
      }),
    ),
    { minLength: 1, maxLength: 40 },
  )
  .map((ops) => {
    const events: LessonEvent[] = [];
    const issued: number[] = [];
    let next = 0;
    for (const op of ops) {
      if (op.kind === 'start') {
        next += op.gap;
        issued.push(next);
        events.push({ t: 'start', lessonId: op.lessonId, requestId: next, stepTypes: op.stepTypes });
      } else {
        // Reference an issued id (possibly stale) or an arbitrary id.
        const base = issued.length ? issued[Math.max(0, Math.min(issued.length - 1, issued.length - 1 + op.offset))] : 0;
        events.push({ t: 'loaded', requestId: op.useAbs ? op.abs : base });
      }
    }
    return events;
  });

describe('Feature: ustaad-learning-platform, Property 1: The latest lesson start wins', () => {
  /**
   * **Validates: Requirements 2.3**
   */
  it('active lesson is the last start; stale loaded never marks a superseded request as loaded', () => {
    fc.assert(
      fc.property(arbLessonEvents, (events) => {
        let state = initialLessonState;
        let lastStart: Extract<LessonEvent, { t: 'start' }> | null = null;
        for (const e of events) {
          const before = state;
          state = reduce(state, e).state;
          if (e.t === 'start') {
            lastStart = e;
          } else if (e.t === 'loaded') {
            if (before.status !== 'ready' && state.status === 'ready') {
              // Only the latest start's request may become ready.
              expect(lastStart).not.toBeNull();
              expect(e.requestId).toBe(lastStart!.requestId);
            } else if (lastStart && e.requestId !== lastStart.requestId) {
              // A stale or unknown loaded event leaves the state untouched.
              expect(state).toBe(before);
            }
          }
          expect(state.activeLessonId).toBe(lastStart ? lastStart.lessonId : null);
        }
      }),
      { numRuns: 200 },
    );
  });
});
