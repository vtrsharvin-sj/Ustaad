// Hindi and Tamil text of the structured quizzes (task 22.1). Only translatable text is replaced: prompt, option text,
// explanation, concept and retry hint. Option ids, answers, accepted answers, keywords and circuits are never touched,
// so grading is identical in every language (typed code answers are still compared in English).
// A question without a usable translation keeps its English text and is flagged `fallback` so the UI can say so.
import { useMemo } from 'react';
import { useUstaadT } from '../i18n/useUstaadT';
import type { Quiz } from '../core/types';
import hi from './i18n/quizzes.hi.json';
import ta from './i18n/quizzes.ta.json';
import { QUIZZES, questionsOf } from './quizzes';

export interface QuizTranslation {
  prompt: string;
  options?: Record<string, string>;
  explanation: string;
  concept: string;
  retryHint: string;
}
interface AssessmentTranslation { prompt: string; explanation: string; concept: string; retryHint: string }
export type QuizTable = Record<string, QuizTranslation[] | Record<string, AssessmentTranslation>>;

/** A quiz as shown to the learner: `fallback` is true when English text is shown for a missing translation. */
export type LocalizedQuiz = Quiz & { fallback?: boolean; questions?: LocalizedQuiz[] };

const TABLES: Record<string, QuizTable | undefined> = { hi: hi as unknown as QuizTable, ta: ta as unknown as QuizTable };

const nonEmpty = (s: unknown): s is string => typeof s === 'string' && s.trim() !== '';

/** Translated copy of one question, or null when the translation is missing or does not match the question. */
function applyQuestion(q: Quiz, tr: QuizTranslation | undefined): LocalizedQuiz | null {
  if (!tr || !nonEmpty(tr.prompt) || !nonEmpty(tr.explanation)) return null;
  let options = q.options;
  if (q.options) {
    const map = tr.options;
    if (q.kind === 'fillCode' && !map) options = q.options;
    else {
      if (!map || q.options.some((o) => !nonEmpty(map[o.id]))) return null;
      options = q.options.map((o) => ({ id: o.id, text: map[o.id] }));
    }
  }
  return {
    ...q,
    prompt: tr.prompt,
    options,
    explanation: tr.explanation,
    concept: nonEmpty(tr.concept) ? tr.concept : q.concept,
    retryHint: q.retryHint === undefined ? undefined : nonEmpty(tr.retryHint) ? tr.retryHint : q.retryHint,
  };
}

/**
 * `lng` is a short Ustaad code ('en' | 'hi' | 'ta'); English and unknown codes return the quiz unchanged.
 * Quizzes that are not the authored one for the topic (a lettered quiz parsed from the step text, or the open question
 * built from the step) are returned unchanged: their text comes from the step translation.
 */
export function localizeQuiz(lessonId: string, quiz: Quiz, lng: string): LocalizedQuiz {
  const table = TABLES[lng];
  return table ? localizeWithTable(table, lessonId, quiz) : quiz;
}

/** `localizeQuiz` with an explicit table (the tests use it to check the English fallback). */
export function localizeWithTable(table: QuizTable, lessonId: string, quiz: Quiz): LocalizedQuiz {
  if (QUIZZES[lessonId]?.quiz !== quiz) return quiz;
  const list = table[lessonId] as QuizTranslation[] | undefined;
  const base = questionsOf(quiz);
  const translated = base.map((q, i) => {
    const out = applyQuestion(q, list?.[i]);
    return out ?? { ...q, fallback: true };
  });
  if (!quiz.questions?.length) return translated[0];
  const head = (table.$assessment as Record<string, AssessmentTranslation> | undefined)?.[lessonId];
  const ok = head && nonEmpty(head.prompt) && nonEmpty(head.explanation);
  return {
    ...quiz,
    prompt: ok ? head.prompt : quiz.prompt,
    explanation: ok ? head.explanation : quiz.explanation,
    concept: ok && nonEmpty(head.concept) ? head.concept : quiz.concept,
    retryHint: ok && nonEmpty(head.retryHint) ? head.retryHint : quiz.retryHint,
    fallback: !ok,
    questions: translated,
  };
}

/** The quiz in the current Ustaad language (the same object while nothing changes). */
export function useLocalizedQuiz<T extends Quiz | null | undefined>(lessonId: string | undefined, quiz: T): T | LocalizedQuiz {
  const { lng } = useUstaadT();
  return useMemo(() => (quiz && lessonId ? localizeQuiz(lessonId, quiz, lng) : quiz), [lessonId, quiz, lng]);
}
