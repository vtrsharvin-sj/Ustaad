// Feature: ustaad-learning-platform, Property 20: Deterministic grading is exact
// **Validates: Requirements 16.2**
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { grade } from '../../ustaad/core/quizGrader';
import { QUIZZES, questionsOf } from '../../ustaad/lessons/quizzes';
import type { Quiz } from '../../ustaad/core/types';

const RUNS = { numRuns: 100 };
const CHOICE = ['mcq', 'truefalse', 'identify', 'findMistake'] as const;

const base = { explanation: 'e', concept: 'c' };

const arbChoice = fc
  .record({
    kind: fc.constantFrom(...CHOICE),
    ids: fc.uniqueArray(fc.stringMatching(/^[a-z0-9]{1,6}$/), { minLength: 2, maxLength: 6 }),
    pick: fc.nat(),
  })
  .map(({ kind, ids, pick }) => {
    const quiz = {
      ...base,
      kind,
      prompt: 'p',
      options: ids.map((id) => ({ id, text: `t-${id}` })),
      answer: ids[pick % ids.length],
    } as Quiz;
    return { quiz, ids, correct: ids[pick % ids.length] };
  });

// Variant of a text: letter case, surrounding whitespace, trailing semicolon.
const arbVariantParams = fc.record({
  upper: fc.boolean(),
  lead: fc.constantFrom('', ' ', '\t', '  '),
  trail: fc.constantFrom('', ' ', '\n', '  '),
  semi: fc.constantFrom('', ';', ' ;', ';;'),
});
type VP = { upper: boolean; lead: string; trail: string; semi: string };
const variant = (s: string, v: VP) => `${v.lead}${v.upper ? s.toUpperCase() : s}${v.semi}${v.trail}`;

const arbWord = fc.stringMatching(/^[a-z][a-z0-9()]{0,9}$/);

describe('Property 20: Deterministic grading is exact', () => {
  it('choice questions: the answer id is correct, any other id is incorrect', () => {
    fc.assert(
      fc.property(arbChoice, ({ quiz, ids, correct }) => {
        expect(grade(quiz, correct).correct).toBe(true);
        for (const id of ids) if (id !== correct) expect(grade(quiz, id).correct).toBe(false);
      }),
      RUNS,
    );
  });

  it('predict/fillCode: case, whitespace and trailing-semicolon variants of an accepted answer are correct', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('predict', 'fillCode') as fc.Arbitrary<'predict' | 'fillCode'>,
        fc.uniqueArray(arbWord, { minLength: 1, maxLength: 4 }),
        fc.nat(),
        arbVariantParams,
        (kind, accepted, which, vp) => {
          const quiz = { ...base, kind, prompt: 'p', answer: accepted[0], acceptedAnswers: accepted } as Quiz;
          const target = accepted[which % accepted.length];
          const v = variant(target, vp);
          expect(grade(quiz, v).correct).toBe(true);
        },
      ),
      RUNS,
    );
  });

  it('findMistake: sets are matched exactly, order-independent', () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.stringMatching(/^[a-z]{1,4}$/), { minLength: 2, maxLength: 6 }),
        fc.integer({ min: 1, max: 63 }),
        fc.nat(),
        (ids, mask, rot) => {
          const set = ids.filter((_, i) => mask & (1 << i));
          fc.pre(set.length > 0 && set.length < ids.length);
          const quiz = { ...base, kind: 'findMistake', prompt: 'p', options: ids.map((id) => ({ id, text: id })), answer: set } as Quiz;
          const r = rot % set.length;
          expect(grade(quiz, [...set.slice(r), ...set.slice(0, r)]).correct).toBe(true);
          expect(grade(quiz, set.slice(1)).correct).toBe(false);
          const extra = ids.find((i) => !set.includes(i))!;
          expect(grade(quiz, [...set, extra]).correct).toBe(false);
        },
      ),
      RUNS,
    );
  });

  it('every real structured quiz grades exactly', () => {
    const all: Quiz[] = Object.values(QUIZZES).flatMap((e) => questionsOf(e.quiz));
    expect(Object.keys(QUIZZES).length).toBeGreaterThanOrEqual(50);
    const det = all.filter((q) => q.kind !== 'open' && q.kind !== 'practical');
    expect(det.length).toBeGreaterThan(50);
    fc.assert(
      fc.property(fc.constantFrom(...det), arbVariantParams, (q, vp) => {
        const answers = Array.isArray(q.answer) ? q.answer : [q.answer as string];
        if (q.options && (CHOICE as readonly string[]).includes(q.kind) || q.options && (q.kind === 'predict' || q.kind === 'identify')) {
          const canon = Array.isArray(q.answer) ? q.answer : (q.answer as string);
          expect(grade(q, canon).correct).toBe(true);
          for (const o of q.options) {
            if (!answers.includes(o.id)) expect(grade(q, o.id).correct).toBe(false);
          }
        } else {
          const accepted = [...answers, ...(q.acceptedAnswers ?? [])];
          for (const a of accepted) {
            const v = variant(a, vp);
            expect(grade(q, v).correct).toBe(true);
          }
        }
      }),
      RUNS,
    );
  });
});

