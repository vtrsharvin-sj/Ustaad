// Feature: ustaad-learning-platform, Property 9: Duration estimate is positive and monotonic
// **Validates: Requirements 6.9**
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { estimateMinutes, type DurationLesson } from '../../ustaad/core/duration';
import type { StepType } from '../../ustaad/core/types';

const arbType = fc.constantFrom<StepType>('explain', 'wire', 'code', 'run', 'quiz');
const arbWords = fc
  .array(fc.constantFrom('a', 'led', 'pin13', 'resistor', 'x'), { maxLength: 400 })
  .map((w) => w.join(' '));
const arbStep = fc.record({ type: arbType, content: arbWords });
const arbLesson = fc.record({ steps: fc.array(arbStep, { maxLength: 12 }) });

const opts = { numRuns: 100 };

describe('Feature: ustaad-learning-platform, Property 9: Duration estimate is positive and monotonic', () => {
  it('is at least 3 minutes for any lesson', () => {
    fc.assert(
      fc.property(arbLesson, (lesson) => {
        expect(estimateMinutes(lesson)).toBeGreaterThanOrEqual(3);
      }),
      opts,
    );
  });

  it('never decreases when a step is appended', () => {
    fc.assert(
      fc.property(arbLesson, arbStep, (lesson, step) => {
        const bigger: DurationLesson = { steps: [...lesson.steps, step] };
        expect(estimateMinutes(bigger)).toBeGreaterThanOrEqual(estimateMinutes(lesson));
      }),
      opts,
    );
  });

  it('never decreases when words are appended to a step', () => {
    fc.assert(
      fc.property(
        fc.record({ steps: fc.array(arbStep, { minLength: 1, maxLength: 12 }) }),
        fc.nat(),
        arbWords,
        (lesson, idx, extra) => {
          const i = idx % lesson.steps.length;
          const steps = lesson.steps.map((s, j) =>
            j === i ? { ...s, content: `${s.content} ${extra}` } : s,
          );
          expect(estimateMinutes({ steps })).toBeGreaterThanOrEqual(estimateMinutes(lesson));
        },
      ),
      opts,
    );
  });
});
