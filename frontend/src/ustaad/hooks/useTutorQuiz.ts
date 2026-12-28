// Quiz answer state for the tutor panel. Deterministic kinds (multiple choice, true or false, identify, find the
// mistake, predict, fill the code, practical circuit) are graded in the browser with no AI call. An open answer is
// graded by Sarvam Prism, with a keyword check when the grader is unreachable. A correct answer reports `quizGraded`
// to the lesson session (the reducer awards the XP once); a wrong one awards nothing. A wrong open answer asks the
// tutor for a hint that does not reveal the answer. The AI never decides completion itself.
import { useCallback, useRef, useState } from 'react';
import type { ValidationResult } from '../core/circuitValidator';
import { isDeterministicKind, type GradeResult } from '../core/quizGrader';
import { resolveQuiz } from '../core/quizSource';
import type { Quiz, StepV2 } from '../core/types';
import { mayAutoCallAi } from '../services/aiStatusStore';
import { gradeQuiz } from '../services/quizGrading';
import { awardForQuiz, quizKey } from '../services/quizXp';
import { ustaadI18n } from '../i18n/instance';
import type { UseLessonSessionApi } from './tutorTypes';
import type { TutorChat } from './useTutorChat';
export type QuizStatus = 'idle' | 'checking' | 'right' | 'wrong';
export interface TutorQuiz {
  answer: string;
  setAnswer: (v: string) => void;
  status: QuizStatus;
  tries: number;
  /** The latest verdict (cleared when the learner changes the answer). */
  result: GradeResult | null;
  /** Right, or two tries used: the learner may move on. */
  settled: boolean;
  /** XP the progress store awarded for the correct answer: null while waiting, 0 when already earned, undefined before a correct answer. */
  xp: number | null | undefined;
  /** Wrong answer: clear it and try again (the number of tries is kept). */
  retry: () => void;
  /** An assessment was passed: report it once and read the XP the store awarded. */
  markPassed: () => void;
  /** `def` defaults to the step's quiz (structured, or the open question built from the step). */
  submit: (step: StepV2 | undefined, def?: Quiz | null) => Promise<void>;
  reset: () => void;
}
/** The text shown in the thread for the learner's answer: the option's text for choice kinds. */
const describeAnswer = (q: Quiz, given: string): string => q.options?.find((o) => o.id === given)?.text ?? given;
export function useTutorQuiz(
  session: UseLessonSessionApi,
  chat: TutorChat,
  onVerdict?: (text: string) => void,
  onAnswer?: (text: string) => void,
  /** Practical questions: validate the circuit now (the verdict is the validator's `complete`). */
  checkCircuit?: () => ValidationResult | null,
): TutorQuiz {
  const [answer, setAnswerState] = useState('');
  const [state, setState] = useState<{ status: QuizStatus; tries: number; result: GradeResult | null }>({ status: 'idle', tries: 0, result: null });
  const [xp, setXp] = useState<number | null | undefined>(undefined);
  const passedRef = useRef(false);
  const reset = useCallback(() => {
    setState({ status: 'idle', tries: 0, result: null });
    setAnswerState('');
    setXp(undefined);
    passedRef.current = false;
  }, []);
  const retry = useCallback(() => {
    setState((q) => ({ ...q, status: 'idle', result: null }));
    setAnswerState('');
  }, []);
  /** Report a correct answer to the lesson session and learn what the store awarded for it. */
  const reportCorrect = useCallback(() => {
    const lessonId = session.lesson?.id;
    const dispatch = () => session.dispatch({ t: 'quizGraded', correct: true });
    // A step that is already done, or a topic in review, records nothing: no wait, no XP.
    if (!lessonId || session.machine.review || session.machine.done[session.step]) { dispatch(); setXp(0); return; }
    setXp(null);
    void awardForQuiz(quizKey(lessonId, session.step), dispatch).then((n) => setXp(n));
  }, [session]);
  const markPassed = useCallback(() => {
    if (passedRef.current) return;
    passedRef.current = true;
    setState((q) => ({ status: 'right', tries: q.tries + 1, result: { correct: true, mode: 'deterministic', detail: 'assessment' } }));
    reportCorrect();
  }, [reportCorrect]);
  // Changing the answer after a wrong verdict clears it, so the card is ready for another try.
  const setAnswer = useCallback((v: string) => {
    setAnswerState(v);
    setState((q) => (q.status === 'wrong' ? { ...q, status: 'idle', result: null } : q));
  }, []);
  const submit = useCallback(async (step: StepV2 | undefined, def?: Quiz | null) => {
    const q = def ?? resolveQuiz(step);
    if (!step || !q || state.status === 'checking') return;
    const practical = q.kind === 'practical';
    if (!practical && !answer.trim()) return;
    const given = answer;
    setState((s) => ({ ...s, status: 'checking' }));
    const signal = session.getSignal();
    let res: GradeResult;
    if (practical) {
      const v = checkCircuit?.() ?? null;
      res = { correct: !!v?.complete, mode: 'deterministic', detail: 'validator' };
    } else {
      chat.push({ role: 'user', text: describeAnswer(q, given) });
      onAnswer?.(describeAnswer(q, given));
      res = await gradeQuiz(q, given, { signal, prompt: step.content });
      if (signal.aborted) return; // the step changed while grading
    }
    const tries = state.tries + 1;
    if (res.correct) {
      setState({ status: 'right', tries, result: res });
      reportCorrect();
      const msg = ustaadI18n.t('tutor.quizRight');
      onVerdict?.(msg);
    } else if (isDeterministicKind(q.kind)) {
      // Graded in the browser: no AI call, nothing awarded, the choice stays visible marked incorrect.
      setState({ status: 'wrong', tries, result: res });
    } else {
      setState({ status: 'wrong', tries, result: res });
      chat.push({ role: 'system', tone: 'bad', text: ustaadI18n.t('tutor.quizWrong') });
      setAnswerState('');
      // The gentle follow-up from the tutor is automatic, so it stops once the AI is blocked or failing.
      if (mayAutoCallAi()) await chat.ask(
        `The quiz question was: ${step.content}\nMy answer was: "${given}" and it was marked wrong. ` +
          'Explain gently what I misunderstood and give me one hint, but do not tell me the final answer.',
        ustaadI18n.t('tutor.quizWrongAsk'),
      );
    }
  }, [answer, state, chat, session, onVerdict, onAnswer, checkCircuit, reportCorrect]);
  return { answer, setAnswer, status: state.status, tries: state.tries, result: state.result, settled: state.status === 'right' || state.tries >= 2, xp, retry, markPassed, submit, reset };
}
