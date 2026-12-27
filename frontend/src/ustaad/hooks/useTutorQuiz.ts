// Quiz answer state for the tutor panel. The answer is graded by Sarvam Prism, with a keyword check when the
// grader is unreachable. A correct answer reports `quizGraded` to the lesson session (the reducer awards the XP);
// a wrong one asks the tutor for a hint that does not reveal the answer. The AI never decides completion itself.
import { useCallback, useState } from 'react';
import type { StepV2 } from '../core/types';
import { scoreQuiz as apiScoreQuiz } from '../services/api';
import { isAiBlocked, mayAutoCallAi } from '../services/aiStatusStore';
import { ustaadI18n } from '../i18n/instance';
import type { UseLessonSessionApi } from './tutorTypes';
import type { TutorChat } from './useTutorChat';

export type QuizStatus = 'idle' | 'checking' | 'right' | 'wrong';

/**
 * Grades an open answer. The AI grader is tried first; when it is blocked (offline, no credits) or fails, the
 * question's keywords decide and `offline` tells the caller to say so.
 */
async function gradeAnswer(question: string, answer: string, keywords: string[], signal: AbortSignal): Promise<{ correct: boolean; offline: boolean }> {
  const byKeywords = () => {
    const a = answer.toLowerCase();
    return { correct: keywords.some((k) => a.includes(k.toLowerCase())), offline: true };
  };
  if (isAiBlocked()) return byKeywords();
  try {
    const r = await apiScoreQuiz({ question, answer, expected_keywords: keywords }, { signal });
    return { correct: r.correct, offline: r.fallback === true };
  } catch {
    // Aborted callers drop the result; any other failure grades by keywords so the quiz keeps working.
    return byKeywords();
  }
}
export interface TutorQuiz {
  answer: string;
  setAnswer: (v: string) => void;
  status: QuizStatus;
  tries: number;
  /** Right, or two tries used: the learner may move on. */
  settled: boolean;
  submit: (step: StepV2 | undefined) => Promise<void>;
  reset: () => void;
}

export function useTutorQuiz(session: UseLessonSessionApi, chat: TutorChat, onVerdict?: (text: string) => void, onAnswer?: (text: string) => void): TutorQuiz {
  const [answer, setAnswer] = useState('');
  const [state, setState] = useState<{ status: QuizStatus; tries: number }>({ status: 'idle', tries: 0 });

  const reset = useCallback(() => {
    setState({ status: 'idle', tries: 0 });
    setAnswer('');
  }, []);

  const submit = useCallback(async (step: StepV2 | undefined) => {
    if (!step || !answer.trim() || state.status === 'checking') return;
    const given = answer;
    setState((q) => ({ ...q, status: 'checking' }));
    chat.push({ role: 'user', text: given });
    onAnswer?.(given);
    const signal = session.getSignal();
    const res = await gradeAnswer(step.content, given, step.keywords ?? [], signal);
    if (signal.aborted) return; // the step changed while grading
    const tries = state.tries + 1;
    if (res.offline) chat.push({ role: 'system', tone: 'info', text: ustaadI18n.t('tutor.quizOfflineCheck') });
    if (res.correct) {
      setState({ status: 'right', tries });
      session.dispatch({ t: 'quizGraded', correct: true });
      const msg = ustaadI18n.t('tutor.quizRight');
      chat.push({ role: 'system', tone: 'good', text: msg });
      onVerdict?.(msg);
    } else {
      setState({ status: 'wrong', tries });
      chat.push({ role: 'system', tone: 'bad', text: ustaadI18n.t('tutor.quizWrong') });
      setAnswer('');
      // The gentle follow-up from the tutor is automatic, so it stops once the AI is blocked or failing.
      if (mayAutoCallAi()) await chat.ask(
        `The quiz question was: ${step.content}\nMy answer was: "${given}" and it was marked wrong. ` +
          'Explain gently what I misunderstood and give me one hint, but do not tell me the final answer.',
        ustaadI18n.t('tutor.quizWrongAsk'),
      );
    }
  }, [answer, state, chat, session, onVerdict, onAnswer]);

  return { answer, setAnswer, status: state.status, tries: state.tries, settled: state.status === 'right' || state.tries >= 2, submit, reset };
}
