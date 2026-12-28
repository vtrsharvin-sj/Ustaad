// Task 22.1: hand-written Hindi and Tamil text for every structured quiz question.
// Coverage, protected tokens, terminology, and "grading is unaffected by the language".
// Validates: Requirements 9.1, 9.4, 9.8, 9.9
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { grade } from '../../ustaad/core/quizGrader';
import { needsTranslation, protect } from '../../ustaad/core/translationProtect';
import type { Quiz } from '../../ustaad/core/types';
import hi from '../../ustaad/lessons/i18n/quizzes.hi.json';
import ta from '../../ustaad/lessons/i18n/quizzes.ta.json';
import { localizeQuiz, localizeWithTable, type LocalizedQuiz, type QuizTable, type QuizTranslation } from '../../ustaad/lessons/localizeQuiz';
import { QUIZZES, questionsOf } from '../../ustaad/lessons/quizzes';

const LANGS = [
  { lng: 'hi', table: hi as unknown as Record<string, QuizTranslation[]>, script: /[\u0900-\u097F]/, banned: /स्तर|पाठ|लेवल/ },
  { lng: 'ta', table: ta as unknown as Record<string, QuizTranslation[]>, script: /[\u0B80-\u0BFF]/, banned: /நிலை|பாடம்|பாடங்கள்|சவால்/ },
];
const IDS = Object.keys(QUIZZES);
const blanks = (s: string) => (s.match(/_{3,}/g) ?? []).length;
// "LEDs" is a protected token; the plural is written as LED + a native suffix.
const tokens = (en: string) => protect(en).tokens.map((t) => (t === 'LEDs' ? 'LED' : t));

describe.each(LANGS)('quiz bank: $lng', ({ lng, table, script, banned }) => {
  const head = (table as unknown as Record<string, Record<string, { prompt: string; explanation: string; concept: string; retryHint: string }>>).$assessment;

  const check = (where: string, en: string, tr: string | undefined, { exact = false } = {}) => {
    expect(typeof tr, `${where} exists`).toBe('string');
    const text = tr as string;
    expect(text.trim(), `${where} not empty`).not.toBe('');
    expect(banned.test(text), `${where} avoids banned terms`).toBe(false);
    expect(text.includes('??') || text.includes('\uFFFD'), `${where} has no mojibake`).toBe(false);
    const missing = tokens(en).filter((t) => !text.includes(t));
    expect(missing, `${where} lost tokens`).toEqual([]);
    expect(blanks(text), `${where} blank count`).toBe(blanks(en));
    const needs = exact ? text !== en : needsTranslation(protect(en).text);
    if (needs) expect(script.test(text), `${where} has the target script`).toBe(true);
  };

  it('covers every topic and every question', () => {
    for (const id of IDS) expect(Array.isArray(table[id]), id).toBe(true);
    expect(Object.keys(table).filter((k) => k !== '$assessment').sort()).toEqual([...IDS].sort());
    expect(IDS.reduce((n, id) => n + questionsOf(QUIZZES[id].quiz).length, 0)).toBe(69);
  });

  it('every question: option ids match, tokens preserved, clean text', () => {
    for (const id of IDS) {
      const qs = questionsOf(QUIZZES[id].quiz);
      expect(table[id], id).toHaveLength(qs.length);
      qs.forEach((q, i) => {
        const tr = table[id][i];
        const w = `${lng} ${id}#${i}`;
        check(`${w}.prompt`, q.prompt, tr.prompt);
        check(`${w}.explanation`, q.explanation, tr.explanation);
        check(`${w}.concept`, q.concept, tr.concept);
        check(`${w}.retryHint`, q.retryHint ?? '', tr.retryHint);
        if (q.options) {
          expect(Object.keys(tr.options ?? {}).sort(), `${w} option ids`).toEqual(q.options.map((o) => o.id).sort());
          for (const o of q.options) check(`${w}.option.${o.id}`, o.text, tr.options?.[o.id], { exact: true });
        } else {
          expect(tr.options, `${w} has no options`).toBeUndefined();
        }
      });
    }
  });

  it('assessments carry translated intro text', () => {
    const assessments = IDS.filter((id) => QUIZZES[id].quiz.questions?.length);
    expect(assessments).toEqual(['l10', 'l20', 'l30', 'l40', 'l50']);
    for (const id of assessments) {
      const q = QUIZZES[id].quiz;
      const w = `${lng} ${id} intro`;
      check(`${w}.prompt`, q.prompt, head[id]?.prompt);
      check(`${w}.explanation`, q.explanation, head[id]?.explanation);
      check(`${w}.concept`, q.concept, head[id]?.concept);
      check(`${w}.retryHint`, q.retryHint ?? '', head[id]?.retryHint);
    }
  });

  it('localizeQuiz returns translated text with no English fallback flags', () => {
    for (const id of IDS) {
      const src = QUIZZES[id].quiz;
      const out = localizeQuiz(id, src, lng);
      expect(out.fallback, id).toBeFalsy();
      for (const q of questionsOf(out) as LocalizedQuiz[]) expect(q.fallback, id).toBeFalsy();
      expect(out.prompt === src.prompt && !src.questions?.length, id).toBe(false);
    }
  });
});

describe('localizeQuiz behaviour', () => {
  it('English and unknown languages return the same quiz object', () => {
    const q = QUIZZES.l3.quiz;
    expect(localizeQuiz('l3', q, 'en')).toBe(q);
    expect(localizeQuiz('l3', q, 'fr')).toBe(q);
  });

  it('a quiz that is not the authored one is returned unchanged', () => {
    const other: Quiz = { ...QUIZZES.l3.quiz };
    expect(localizeQuiz('l3', other, 'hi')).toBe(other);
  });

  it('a missing translation keeps the English text and is flagged as fallback', () => {
    const q = QUIZZES.l3.quiz;
    const out = localizeWithTable({} as QuizTable, 'l3', q);
    expect(out.fallback).toBe(true);
    expect(out.prompt).toBe(q.prompt);
    expect(out.options).toEqual(q.options);
    // A translation that lacks an option is not half-applied.
    const bad = { l3: [{ prompt: 'x', options: { a: 'one' }, explanation: 'y', concept: 'c', retryHint: 'r' }] } as unknown as QuizTable;
    expect(localizeWithTable(bad, 'l3', q).fallback).toBe(true);
  });

  it('assessments keep per-question fallback', () => {
    const q = QUIZZES.l10.quiz;
    const table = { l10: [(hi as unknown as Record<string, QuizTranslation[]>).l10[0]] } as unknown as QuizTable;
    const out = localizeWithTable(table, 'l10', q);
    expect(out.questions).toHaveLength(5);
    expect(out.questions?.[0].fallback).toBeFalsy();
    expect(out.questions?.[1].fallback).toBe(true);
    expect(out.fallback).toBe(true);
  });
});

describe('grading is unaffected by the language', () => {
  const all = IDS.flatMap((id) => questionsOf(QUIZZES[id].quiz).map((q, i) => ({ id, i, q })));
  const answers = (q: Quiz): string[] => [
    ...(q.options?.map((o) => o.id) ?? []),
    ...(Array.isArray(q.answer) ? q.answer : q.answer ? [q.answer] : []),
    ...(q.acceptedAnswers ?? []),
  ];

  it('ids, answers and accepted answers are identical in every language', () => {
    for (const lng of ['hi', 'ta']) {
      for (const id of IDS) {
        const src = QUIZZES[id].quiz;
        const out = localizeQuiz(id, src, lng);
        const a = questionsOf(src);
        const b = questionsOf(out);
        a.forEach((q, i) => {
          expect(b[i].kind).toBe(q.kind);
          expect(b[i].answer).toEqual(q.answer);
          expect(b[i].acceptedAnswers).toEqual(q.acceptedAnswers);
          expect(b[i].keywords).toEqual(q.keywords);
          expect(b[i].options?.map((o) => o.id)).toEqual(q.options?.map((o) => o.id));
          expect(b[i].reviewConceptStep).toBe(q.reviewConceptStep);
        });
      }
    }
  });

  it('grade(localized, x) equals grade(original, x) for any answer', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...all), fc.constantFrom('hi', 'ta'), fc.nat(40), fc.string({ maxLength: 12 }), fc.boolean(),
        ({ id, i, q }, lng, pick, random, complete) => {
          if (q.kind === 'open') return true; // graded by the AI or keywords, not deterministic
          const localized = questionsOf(localizeQuiz(id, QUIZZES[id].quiz, lng))[i];
          const pool = answers(q);
          const given = q.kind === 'practical' ? { complete } : pick % 3 === 0 || pool.length === 0 ? random : pool[pick % pool.length];
          const a = grade(q, given);
          const b = grade(localized, given);
          return a.correct === b.correct && a.mode === b.mode;
        },
      ),
      { numRuns: 300 },
    );
  });
});
