// Feature: ustaad-learning-platform, Property 21: Lettered quiz conversion preserves options
// **Validates: Requirements 16.8**
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { getLesson } from '../../ustaad/lessons';
import { QUIZZES } from '../../ustaad/lessons/quizzes';
import { deriveAnswer, parseLetteredOptions, parseQuizStep } from '../../ustaad/lessons/quizParse';

const word = fc.stringMatching(/^[a-z0-9]{2,8}$/);
const textLine = fc.array(word, { minLength: 1, maxLength: 4 }).map((w) => w.join(' '));
const prompt = fc.array(word, { minLength: 1, maxLength: 8 }).map((w) => w.join(' ') + '?');

const arbQuiz = fc
  .record({
    prompt,
    texts: fc.array(textLine, { minLength: 2, maxLength: 5 }),
    other: fc.array(word, { maxLength: 3 }),
    upper: fc.boolean(),
  })
  .chain((r) =>
    fc.integer({ min: 0, max: r.texts.length - 1 }).map((correct) => ({ ...r, correct })),
  );

const letter = (i: number) => String.fromCharCode(97 + i);
const render = (p: string, options: { id: string; text: string }[]) =>
  `Question: ${p}\n\n` + options.map((o) => `${o.id.toUpperCase()}) ${o.text}`).join('\n');

describe('Property 21: Lettered quiz conversion preserves options', () => {
  it('parses options in order, derives the named letter, and round-trips', () => {
    fc.assert(
      fc.property(arbQuiz, (q) => {
        const expected = q.texts.map((text, i) => ({ id: letter(i), text }));
        const content = render(q.prompt, expected);
        const parsed = parseLetteredOptions(content)!;
        expect(parsed.options).toEqual(expected);
        expect(parsed.prompt).toBe(q.prompt);

        const named = letter(q.correct);
        const keywords = [...q.other, q.upper ? named.toUpperCase() : named];
        expect(deriveAnswer(parsed.options, keywords)).toBe(named);
        const quiz = parseQuizStep({ heading: 'h', content, keywords });
        expect(quiz.kind).toBe('mcq');
        expect(quiz.answer).toBe(named);

        const again = parseLetteredOptions(render(parsed.prompt, parsed.options))!;
        expect(again).toEqual(parsed);
      }),
      { numRuns: 100 },
    );
  });

  it('real lettered quiz steps parse to the committed options', () => {
    for (const [id, step] of [['l1', 3], ['l5', 2], ['l12', 3]] as const) {
      const entry = QUIZZES[id];
      expect(entry.step).toBe(step);
      const parsed = parseQuizStep(getLesson(id)!.steps[entry.step]);
      expect(parsed.kind).toBe('mcq');
      expect(parsed.options).toEqual(entry.quiz.options);
      expect(parsed.answer).toBe(entry.quiz.answer);
    }
  });
});
