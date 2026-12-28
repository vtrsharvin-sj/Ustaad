// Quiz grading (requirements 16.1-16.5; design: Quiz engine). Pure and deterministic: no React, fetch or storage.
//   - mcq, truefalse, identify, findMistake: exact option id.
//   - predict, fillCode: normalised text (whitespace, case, trailing `;`) or numeric equivalence, against a list of
//     accepted answers.
//   - practical: correct only when the circuit validator reports `complete`.
//   - open: graded by Prism in services/quizGrading.ts; this module holds the keyword fallback it uses.
// Assessments (several questions) pass at 60%.
import type { Quiz } from './types';
export type GradeMode = 'deterministic' | 'ai' | 'keyword';
/** A learner's answer: an option id or typed text, several ids (find-the-mistake), or a validator result. */
export type QuizAnswerValue = string | string[] | { complete: boolean };
export interface GradeResult {
  correct: boolean;
  mode: GradeMode;
  /** Why: no-answer, exact, normalized, numeric, set, validator, keyword-match, keyword-miss, ai, unsupported. */
  detail: string;
  /** True when the keyword check stood in for the AI grader, so the UI can say an offline check was used. */
  offline?: boolean;
  /** The learner's response, echoed so it is never lost with the verdict. */
  response?: string;
}
/** A quiz that may carry sub-questions (module assessments). */
export type AssessmentQuiz = Quiz & { questions?: Quiz[] };
export const PASS_THRESHOLD = 0.6;
const CHOICE_KINDS: ReadonlySet<Quiz['kind']> = new Set(['mcq', 'truefalse', 'identify', 'findMistake']);
const TEXT_KINDS: ReadonlySet<Quiz['kind']> = new Set(['predict', 'fillCode']);
export const isChoiceKind = (k: Quiz['kind']): boolean => CHOICE_KINDS.has(k);
/** Kinds graded without any network call. */
export const isDeterministicKind = (k: Quiz['kind']): boolean => k !== 'open';
const toList = (a: string | string[] | undefined): string[] => (a === undefined ? [] : Array.isArray(a) ? a : [a]);
/** Whitespace collapsed, lower case, wrapping quotes and a trailing `;` dropped. */
export function normalizeText(s: string): string {
  let t = s.trim().replace(/\s+/g, ' ').toLowerCase();
  t = t.replace(/\s*;+$/, '').trim();
  if (t.length >= 2 && /^(["'`]).*\1$/.test(t)) t = t.slice(1, -1).trim();
  return t;
}
function asNumber(s: string): number | null {
  const t = normalizeText(s);
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
const asText = (a: QuizAnswerValue): string => (typeof a === 'string' ? a : Array.isArray(a) ? a.join(', ') : '');
/** True when the answer matches an accepted text after normalisation or numeric equivalence. */
export function textMatches(given: string, accepted: string[]): 'exact' | 'normalized' | 'numeric' | null {
  if (accepted.includes(given)) return 'exact';
  const g = normalizeText(given);
  if (accepted.some((a) => normalizeText(a) === g)) return 'normalized';
  const gn = asNumber(given);
  if (gn !== null && accepted.some((a) => asNumber(a) === gn)) return 'numeric';
  return null;
}
/** Keyword grading of an open answer: any keyword inside the answer (case-insensitive). */
export function gradeKeywords(quiz: Quiz, answer: string, offline = false): GradeResult {
  const a = answer.toLowerCase();
  const base = { mode: 'keyword' as const, response: answer, ...(offline ? { offline: true } : {}) };
  if (!answer.trim()) return { ...base, correct: false, detail: 'no-answer' };
  const hit = (quiz.keywords ?? []).some((k) => k.trim() !== '' && a.includes(k.toLowerCase()));
  return { ...base, correct: hit, detail: hit ? 'keyword-match' : 'keyword-miss' };
}
/**
 * Grade any question synchronously. Open questions get the keyword check here (mode 'keyword'); the Prism path
 * lives in services/quizGrading.ts and falls back to this.
 */
export function grade(quiz: Quiz, answer: QuizAnswerValue): GradeResult {
  const response = asText(answer);
  const det = (correct: boolean, detail: string): GradeResult => ({ correct, mode: 'deterministic', detail, response });
  if (quiz.kind === 'practical') {
    if (typeof answer === 'object' && !Array.isArray(answer) && typeof answer.complete === 'boolean') {
      return { correct: answer.complete, mode: 'deterministic', detail: 'validator', response: answer.complete ? 'complete' : 'incomplete' };
    }
    return det(false, 'no-answer');
  }
  if (quiz.kind === 'open') return gradeKeywords(quiz, response);
  if (typeof answer === 'object' && !Array.isArray(answer)) return det(false, 'unsupported');
  const accepted = toList(quiz.answer);
  if (quiz.kind === 'fillCode' && quiz.options?.length) {
    return det(typeof answer === 'string' && accepted.includes(answer), 'choice');
  }
  if (CHOICE_KINDS.has(quiz.kind)) {
    if (Array.isArray(answer)) {
      if (answer.length === 0) return det(false, 'no-answer');
      const same = answer.length === accepted.length && accepted.every((x) => answer.includes(x)) && answer.every((x) => accepted.includes(x));
      return det(same, 'set');
    }
    if (answer === '') return det(false, 'no-answer');
    return det(accepted.includes(answer), 'exact');
  }
  if (TEXT_KINDS.has(quiz.kind)) {
    const text = asText(answer);
    if (!text.trim()) return det(false, 'no-answer');
    const m = textMatches(text, [...accepted, ...(quiz.acceptedAnswers ?? [])]);
    return det(m !== null, m ?? 'miss');
  }
  return det(false, 'unsupported');
}
export interface AssessmentResult {
  results: GradeResult[];
  correctCount: number;
  total: number;
  /** correctCount / total, 0 when there are no questions. */
  score: number;
  passed: boolean;
  /** Indexes of the questions answered wrong or not at all. */
  failedIndexes: number[];
}
/**
 * Grade a module assessment. `answers[i]` belongs to `questions[i]`. `preGraded` supplies verdicts decided
 * elsewhere (an AI-graded open answer, a validator-graded practical question); otherwise open questions use the
 * keyword check. The pass mark is 60%.
 */
export function gradeAssessment(
  questions: readonly Quiz[],
  answers: ReadonlyArray<QuizAnswerValue | undefined> | Readonly<Record<number, QuizAnswerValue>>,
  preGraded: Readonly<Record<number, GradeResult>> = {},
): AssessmentResult {
  const results = questions.map((q, i) => {
    const pre = preGraded[i];
    if (pre) return pre;
    const a = (answers as Record<number, QuizAnswerValue | undefined>)[i];
    return a === undefined ? ({ correct: false, mode: 'deterministic', detail: 'no-answer' } as GradeResult) : grade(q, a);
  });
  const correctCount = results.filter((r) => r.correct).length;
  const total = questions.length;
  const score = total === 0 ? 0 : correctCount / total;
  return {
    results,
    correctCount,
    total,
    score,
    passed: total > 0 && score >= PASS_THRESHOLD,
    failedIndexes: results.flatMap((r, i) => (r.correct ? [] : [i])),
  };
}
