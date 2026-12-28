import { describe, expect, it } from 'vitest';
import { LESSONS, getLesson } from '../../ustaad/lessons';
import { getStepCircuit } from '../../ustaad/lessons/circuits';
import { QUIZZES, getQuiz, questionsOf } from '../../ustaad/lessons/quizzes';
import { deriveAnswer, normalizeAnswer, parseLetteredOptions, parseQuizStep } from '../../ustaad/lessons/quizParse';
import type { Quiz } from '../../ustaad/core/types';

const ASSESSMENTS = ['l10', 'l20', 'l30', 'l40', 'l50'];
const quizSteps = LESSONS.flatMap((l) => l.steps.map((s, i) => ({ l, s, i })).filter((x) => x.s.type === 'quiz'));

describe('quizParse', () => {
  it('parses lesson 1 as mcq with answer b', () => {
    const q = parseQuizStep(getLesson('l1')!.steps[3]);
    expect(q.kind).toBe('mcq');
    expect(q.answer).toBe('b');
    expect(q.options?.map((o) => o.id)).toEqual(['a', 'b', 'c']);
    expect(q.options?.[1].text).toBe('anode, power');
    expect(q.prompt.startsWith('An LED has two legs')).toBe(true);
  });
  it('parses lessons 5 and 12 with their existing keywords', () => {
    expect(parseQuizStep(getLesson('l5')!.steps[2]).answer).toBe('c');
    expect(parseQuizStep(getLesson('l12')!.steps[3]).answer).toBe('b');
  });
  it('keeps unlettered quizzes open with their keywords', () => {
    const step = getLesson('l2')!.steps[3];
    const q = parseQuizStep(step);
    expect(q.kind).toBe('open');
    expect(q.keywords).toEqual(step.keywords);
  });
  it('falls back to open when the answer cannot be derived', () => {
    const q = parseQuizStep({ heading: 'h', content: 'Question: x\n\nA) one\nB) two', keywords: ['zzz'] });
    expect(q.kind).toBe('open');
  });
  it('needs two or more options and distinct letters', () => {
    expect(parseLetteredOptions('Question: x\nA) only')).toBeUndefined();
    expect(parseLetteredOptions('A) x\nA) y')).toBeUndefined();
  });
  it('derives the answer from a unique keyword text match', () => {
    const o = [{ id: 'a', text: 'HIGH' }, { id: 'b', text: 'LOW' }];
    expect(deriveAnswer(o, ['low'])).toBe('b');
    expect(deriveAnswer(o, ['high', 'low'])).toBeUndefined();
  });
  it('normalizes answers', () => {
    expect(normalizeAnswer('  440   Hz ')).toBe('440 hz');
  });
});

describe('structured quizzes', () => {
  it('covers every quiz step of the 50 topics at the right step index', () => {
    expect(quizSteps).toHaveLength(50);
    for (const { l, i } of quizSteps) {
      const e = QUIZZES[l.id];
      expect(e, l.id).toBeDefined();
      expect(e.step, l.id).toBe(i);
      expect(getQuiz(l.id, i), l.id).toBe(e.quiz);
    }
    expect(Object.keys(QUIZZES)).toHaveLength(50);
  });
  it('returns undefined for non-quiz steps', () => {
    expect(getQuiz('l1', 0)).toBeUndefined();
    expect(getQuiz('nope', 0)).toBeUndefined();
  });
  it('gives every question an explanation, a concept and a retry hint', () => {
    for (const { l } of quizSteps) {
      const quiz = getQuiz(l.id, QUIZZES[l.id].step)!;
      expect(quiz.explanation.length, l.id).toBeGreaterThan(10);
      expect(quiz.concept.length, l.id).toBeGreaterThan(2);
      for (const q of questionsOf(quiz)) {
        expect(q.explanation.length, l.id).toBeGreaterThan(10);
        expect(q.concept.length, l.id).toBeGreaterThan(2);
        expect(q.retryHint?.length ?? 0, l.id).toBeGreaterThan(5);
        expect(q.reviewConceptStep ?? 0, l.id).toBeLessThan(QUIZZES[l.id].step);
      }
    }
  });
  it('keeps each question gradable', () => {
    for (const { l } of quizSteps) {
      for (const q of questionsOf(getQuiz(l.id, QUIZZES[l.id].step)!)) {
        const ids = q.options?.map((o) => o.id) ?? [];
        if (['mcq', 'truefalse', 'predict', 'identify', 'findMistake'].includes(q.kind)) {
          expect(ids.length, l.id).toBeGreaterThanOrEqual(2);
          expect(new Set(ids).size, l.id).toBe(ids.length);
          expect(typeof q.answer, l.id).toBe('string');
          expect(ids, l.id).toContain(q.answer);
        } else if (q.kind === 'fillCode') {
          if (q.options?.length) {
            expect(ids.length, l.id).toBeGreaterThanOrEqual(2);
            expect(ids, l.id).toContain(q.answer);
          } else {
            expect(q.acceptedAnswers?.map(normalizeAnswer), l.id).toContain(normalizeAnswer(String(q.answer)));
          }
          expect(q.prompt, l.id).toContain('___');
        } else if (q.kind === 'open') {
          expect(q.keywords?.length, l.id).toBeGreaterThan(0);
        } else if (q.kind === 'practical') {
          expect(q.circuit?.required.length, l.id).toBeGreaterThan(0);
        }
      }
    }
  });
  it('uses real circuit specs from circuits.ts for practical questions', () => {
    const found: string[] = [];
    for (const { l } of quizSteps) {
      for (const q of questionsOf(getQuiz(l.id, QUIZZES[l.id].step)!)) {
        if (q.kind !== 'practical') continue;
        found.push(l.id);
        const lessonSpecs = l.steps.map((_, i) => getStepCircuit(l.id, i)?.spec).filter(Boolean);
        expect(lessonSpecs).toContainEqual(q.circuit);
      }
    }
    expect(found).toEqual(['l10', 'l20']);
  });
  it('gives each module assessment 3 to 5 mixed questions and a 60% pass mark', () => {
    for (const id of ASSESSMENTS) {
      const quiz = QUIZZES[id].quiz;
      expect(quiz.questions!.length, id).toBeGreaterThanOrEqual(3);
      expect(quiz.questions!.length, id).toBeLessThanOrEqual(5);
      expect(quiz.passThreshold, id).toBe(0.6);
      expect(new Set(quiz.questions!.map((q) => q.kind)).size, id).toBeGreaterThanOrEqual(3);
    }
    for (const { l } of quizSteps) if (!ASSESSMENTS.includes(l.id)) expect(QUIZZES[l.id].quiz.questions).toBeUndefined();
  });
  it('matches the parsed lettered quizzes (lessons 1, 5, 12)', () => {
    for (const [id, step] of [['l1', 3], ['l5', 2], ['l12', 3]] as const) {
      const parsed = parseQuizStep(getLesson(id)!.steps[step]);
      const s: Quiz = QUIZZES[id].quiz;
      expect(s.options, id).toEqual(parsed.options);
      expect(s.answer, id).toBe(parsed.answer);
    }
  });
  it('prints the topic to kind table', () => {
    const rows = quizSteps.map(({ l }) => {
      const q = QUIZZES[l.id].quiz;
      return `${l.id}\t${questionsOf(q).map((x) => x.kind).join(', ')}`;
    });
    console.log('topic\tkinds\n' + rows.join('\n'));
    expect(rows).toHaveLength(50);
  });
});
