// Which quiz a quiz step presents. The structured quiz authored for the topic (lessons/quizzes.ts, or the lettered
// quiz parsed from the step text) wins; then an explicit step.quiz; otherwise the step is the v1 open question:
// the step text is the prompt and the keywords decide.
import { getQuiz } from '../lessons/quizzes';
import type { Quiz, StepV2 } from './types';
export function resolveQuiz(step: StepV2 | undefined, lessonId?: string, stepIndex?: number): Quiz | null {
  if (!step || step.type !== 'quiz') return null;
  if (lessonId !== undefined && stepIndex !== undefined) {
    const q = getQuiz(lessonId, stepIndex);
    if (q) return q;
  }
  if (step.quiz) return step.quiz;
  return { kind: 'open', prompt: step.content, keywords: step.keywords ?? [], explanation: '', concept: step.heading };
}
