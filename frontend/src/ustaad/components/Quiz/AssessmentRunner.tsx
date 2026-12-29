// Runs a multi-question module assessment: one question at a time with progress, then the score, pass or fail
// (100% to pass) and a retry of the questions that were missed. Grading goes through `grade` (default: the
// async grader, which uses Prism for open answers and the keyword check offline).
import { Check, CircleX, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { gradeAssessment, isDeterministicKind, PASS_THRESHOLD, type AssessmentResult, type GradeResult } from '../../core/quizGrader';
import type { Quiz } from '../../core/types';
import { usePracticalCheck } from '../../hooks/usePracticalCheck';
import { useUstaadT } from '../../i18n/useUstaadT';
import { gradeQuiz } from '../../services/quizGrading';
import { QuizCard } from './QuizCard';
import { QuizFeedback } from './QuizFeedback';

/** Answers of one attempt, kept by the host so the attempt survives leaving the step (to review a concept). */
export interface AssessmentMemory {
  current: {
    queue: number[];
    pos: number;
    answers: Record<number, string>;
    results: Record<number, GradeResult>;
    finished: boolean;
  } | null;
}
export interface AssessmentRunnerProps {
  questions: Quiz[];
  /** Board the practical questions are checked on. */
  board?: string;
  /** Called each time a round ends (first attempt and each retry) with the combined result. */
  onFinish?: (result: AssessmentResult) => void;
  /** Override the grader (tests). */
  grade?: (quiz: Quiz, answer: string) => Promise<GradeResult>;
  /** In-memory attempt state owned by the host (this attempt only; nothing is stored on disk). */
  attempt?: AssessmentMemory;
  /** Lets the learner jump to the topic step that teaches a question's concept. */
  onReviewConcept?: (step: number) => void;
  /** Ask the AI tutor why an answer was wrong (omit when the AI is unavailable). */
  onWhy?: (quiz: Quiz) => void;
}
const isDeterministic = (q: Quiz): boolean => isDeterministicKind(q.kind);
export function AssessmentRunner({ questions, board, onFinish, grade, attempt, onReviewConcept, onWhy }: AssessmentRunnerProps) {
  const { t } = useUstaadT();
  const saved = attempt?.current;
  const [queue, setQueue] = useState<number[]>(() => saved?.queue ?? questions.map((_, i) => i));
  const [pos, setPos] = useState(saved?.pos ?? 0);
  const [answers, setAnswers] = useState<Record<number, string>>(saved?.answers ?? {});
  const [results, setResults] = useState<Record<number, GradeResult>>(saved?.results ?? {});
  const [checking, setChecking] = useState(false);
  const [finished, setFinished] = useState(saved?.finished ?? false);
  // eslint-disable-next-line react-hooks/immutability -- the host-owned attempt is written so it survives leaving the step
  useEffect(() => { if (attempt) attempt.current = { queue, pos, answers, results, finished }; }, [attempt, queue, pos, answers, results, finished]);
  const idx = queue[pos];
  const quiz = questions[idx];
  const practical = usePracticalCheck(quiz?.kind === 'practical' ? quiz : null, board);
  const aliveRef = useRef(true);
  useEffect(() => { aliveRef.current = true; return () => { aliveRef.current = false; }; }, []);
  const submit = useCallback(async () => {
    if (!quiz || checking || results[idx]) return;
    setChecking(true);
    let r: GradeResult;
    if (quiz.kind === 'practical') {
      const v = practical.check();
      r = { correct: !!v?.complete, mode: 'deterministic', detail: 'validator' };
    } else {
      r = await (grade ?? ((q, a) => gradeQuiz(q, a)))(quiz, answers[idx] ?? '');
    }
    if (!aliveRef.current) return;
    setResults((m) => ({ ...m, [idx]: r }));
    setChecking(false);
  }, [quiz, checking, results, idx, practical, grade, answers]);
  const outcome = finished ? gradeAssessment(questions, answers, results) : null;
  const onFinishRef = useRef(onFinish);
  useEffect(() => { onFinishRef.current = onFinish; });
  useEffect(() => {
    if (finished) onFinishRef.current?.(gradeAssessment(questions, answers, results));
    // Once per round: only the end of a round triggers it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);
  const advance = () => {
    if (pos + 1 < queue.length) { setPos(pos + 1); practical.reset(); }
    else setFinished(true);
  };
  const restart = () => {
    setQueue(questions.map((_, i) => i));
    setPos(0);
    setAnswers({});
    setResults({});
    setFinished(false);
    practical.reset();
  };
  const retryQuestion = () => {
    setAnswers((a) => { const n = { ...a }; delete n[idx]; return n; });
    setResults((r) => { const n = { ...r }; delete n[idx]; return n; });
    practical.reset();
  };
  const retryFailed = () => {
    if (!outcome) return;
    const failed = outcome.failedIndexes;
    setAnswers((a) => { const n = { ...a }; failed.forEach((i) => delete n[i]); return n; });
    setResults((r) => { const n = { ...r }; failed.forEach((i) => delete n[i]); return n; });
    setQueue(failed);
    setPos(0);
    setFinished(false);
    practical.reset();
  };
  if (outcome) {
    return (
      <section className="ustaad-assess" data-testid="assessment-result" aria-label={t('quiz.assessment')}>
        <h3 className="ustaad-assess__title" role="status" data-passed={outcome.passed}>
          {outcome.passed ? <Check size={20} aria-hidden="true" /> : <CircleX size={20} aria-hidden="true" />} {outcome.passed ? t('quiz.passed') : t('quiz.notPassed')}
        </h3>
        <p data-testid="assessment-score">{t('quiz.score', { correct: outcome.correctCount, total: outcome.total })} ({Math.round(outcome.score * 100)}%)</p>
        <p className="ustaad-assess__mark">{t('quiz.passMark', { pct: Math.round(PASS_THRESHOLD * 100) })}</p>
        <ol className="ustaad-assess__list">
          {outcome.results.map((r, i) => (
            <li key={i} data-state={r.correct ? 'correct' : 'incorrect'}>
              {r.correct ? <Check size={16} aria-hidden="true" /> : <CircleX size={16} aria-hidden="true" />}
              <span>{t('quiz.questionOf', { n: i + 1, total: questions.length })}: {r.correct ? t('quiz.correct') : t('quiz.incorrect')}</span>
            </li>
          ))}
        </ol>
        {outcome.failedIndexes.length > 0 && (
          <div className="ustaad-assess__btns">
            <button type="button" className="ustaad-quiz-btn" data-testid="assessment-retry" onClick={retryFailed}>
              <RotateCcw size={18} aria-hidden="true" /> {t('quiz.retryFailed')}
            </button>
            {!outcome.passed && (
              <button type="button" className="ustaad-quiz-btn ustaad-quiz-btn--secondary" data-testid="assessment-restart" onClick={restart}>
              <RotateCcw size={18} aria-hidden="true" /> {t('quiz.restart')}
            </button>
            )}
          </div>
        )}
      </section>
    );
  }
  if (!quiz) return null;
  const result = results[idx];
  const isPractical = quiz.kind === 'practical';
  return (
    <section className="ustaad-assess" aria-label={t('quiz.assessment')}>
      <p className="ustaad-assess__mark">{t('quiz.passMark', { pct: Math.round(PASS_THRESHOLD * 100) })}</p>
      <div className="ustaad-assess__progress">
        <span data-testid="assessment-position">{t('quiz.questionOf', { n: pos + 1, total: queue.length })}</span>
        <div role="progressbar" aria-label={t('quiz.progress')} aria-valuemin={0} aria-valuemax={queue.length} aria-valuenow={pos + (result ? 1 : 0)} className="ustaad-assess__bar">
          <span style={{ width: `${((pos + (result ? 1 : 0)) / queue.length) * 100}%` }} />
        </div>
      </div>
      <QuizCard
        key={idx}
        quiz={quiz}
        value={answers[idx] ?? ''}
        onChange={(v) => setAnswers((a) => ({ ...a, [idx]: v }))}
        onSubmit={() => void submit()}
        checking={checking}
        result={result ? { correct: result.correct, offline: result.offline } : null}
        showSubmit={!result}
        practical={isPractical ? { result: practical.result, onCheck: () => void submit() } : undefined}
        feedback={result ? (
          <QuizFeedback
            quiz={quiz}
            correct={result.correct}
            nextText={result.correct ? t(pos + 1 < queue.length ? 'quiz.next' : 'quiz.seeResults') : undefined}
            onRetry={result.correct ? undefined : retryQuestion}
            onReview={result.correct || !onReviewConcept || quiz.reviewConceptStep === undefined ? undefined : () => onReviewConcept(quiz.reviewConceptStep as number)}
            onWhy={result.correct || !onWhy || !isDeterministic(quiz) ? undefined : () => onWhy(quiz)}
          />
        ) : undefined}
      />
      {result && (
        <button type="button" className="ustaad-quiz-btn" data-testid="assessment-next" onClick={advance}>
          {pos + 1 < queue.length ? t('quiz.next') : t('quiz.seeResults')}
        </button>
      )}
    </section>
  );
}
