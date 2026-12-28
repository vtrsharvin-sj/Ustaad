// Async quiz grading. Deterministic kinds never touch the network. An open answer goes to Sarvam Prism through
// the backend; when the AI is blocked or the call fails, the question's keywords decide and the result carries
// `offline: true` so the UI can say an offline check was used. The learner's response is echoed in the result.
import { grade, gradeKeywords, type GradeResult, type QuizAnswerValue } from '../core/quizGrader';
import type { Quiz } from '../core/types';
import { isAiBlocked } from './aiStatusStore';
import { scoreQuiz } from './api';
export async function gradeQuiz(quiz: Quiz, answer: QuizAnswerValue, opts: { signal?: AbortSignal; prompt?: string } = {}): Promise<GradeResult> {
  if (quiz.kind !== 'open') return grade(quiz, answer);
  const text = typeof answer === 'string' ? answer : '';
  if (!text.trim()) return gradeKeywords(quiz, text);
  if (isAiBlocked()) return gradeKeywords(quiz, text, true);
  try {
    const r = await scoreQuiz({ question: opts.prompt ?? quiz.prompt, answer: text, expected_keywords: quiz.keywords ?? [] }, { signal: opts.signal });
    // The backend itself fell back to keywords: report that as an offline check.
    if (r.fallback) return { correct: r.correct, mode: 'keyword', detail: 'keyword-backend', offline: true, response: text };
    return { correct: r.correct, mode: 'ai', detail: 'ai', response: text };
  } catch {
    // An aborted caller drops the result; any other failure keeps the quiz usable with keywords.
    return gradeKeywords(quiz, text, true);
  }
}
