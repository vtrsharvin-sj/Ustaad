// One quiz question: the prompt, the answer control for its kind, an optional Check answer button and a minimal
// inline status (the full feedback card with explanation, XP and retry is task 13.5, which fills `feedback`).
import { Check, Loader2, X } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import type { ValidationResult } from '../../core/circuitValidator';
import type { Quiz } from '../../core/types';
import { useUstaadT } from '../../i18n/useUstaadT';
import type { LocalizedQuiz } from '../../lessons/localizeQuiz';
import { EnglishMarker } from '../EnglishMarker';
import { FillCode } from './FillCode';
import { FindMistake } from './FindMistake';
import { IdentifyComponent } from './IdentifyComponent';
import { MultipleChoice } from './MultipleChoice';
import { OpenAnswer } from './OpenAnswer';
import { PracticalQuiz } from './PracticalQuiz';
import { PredictOutput } from './PredictOutput';
import { QuizPrompt, type QuestionProps, type Verdict } from './shared';
import { TrueFalse } from './TrueFalse';
import './quiz.css';
/** The graded outcome the card shows. */
export interface QuizResultView {
  correct: boolean;
  /** The keyword check stood in for the AI grader. */
  offline?: boolean;
}
export interface QuizCardProps {
  quiz: Quiz;
  /** The answer: an option id or typed text. Unused by practical questions. */
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  /** Grading in progress. */
  checking?: boolean;
  /** Set once graded. A correct result locks the answer. */
  result?: QuizResultView | null;
  /** Show the card's own Check answer button (the tutor offers it as its main action instead). */
  showSubmit?: boolean;
  /** Practical questions: the validator result and the check action. */
  practical?: { result: ValidationResult | null; onCheck: () => void };
  focusToken?: number;
  /** Slot for the full feedback card (task 13.5). */
  feedback?: ReactNode;
}
const BY_KIND: Record<Exclude<Quiz['kind'], 'practical'>, (p: QuestionProps) => ReactNode> = {
  mcq: MultipleChoice,
  truefalse: TrueFalse,
  identify: IdentifyComponent,
  findMistake: FindMistake,
  predict: PredictOutput,
  fillCode: FillCode,
  open: OpenAnswer,
};
export function QuizCard({ quiz, value, onChange, onSubmit, checking, result, showSubmit = true, practical, focusToken, feedback }: QuizCardProps) {
  const { t } = useUstaadT();
  const promptId = useId();
  const verdict: Verdict = result ? (result.correct ? 'correct' : 'incorrect') : null;
  const locked = !!checking || result?.correct === true;
  const props: QuestionProps = { quiz, value, onChange, onSubmit, disabled: locked, verdict, promptId, focusToken };
  const Question = quiz.kind === 'practical' ? null : BY_KIND[quiz.kind];
  const canSubmit = quiz.kind === 'practical' ? false : value.trim() !== '';
  return (
    <section className="ustaad-quiz" data-kind={quiz.kind} data-testid="quiz-card" aria-label={t('quiz.region')}>
      {(quiz as LocalizedQuiz).fallback && <p className="ustaad-quiz-english" data-testid="quiz-english"><EnglishMarker /></p>}
      {quiz.kind !== 'fillCode' && <QuizPrompt text={quiz.prompt} id={promptId} />}
      {Question ? <Question {...props} /> : (
        <PracticalQuiz quiz={quiz} promptId={promptId} result={practical?.result ?? null} onCheck={practical?.onCheck ?? (() => {})} disabled={locked} verdict={verdict} showCheck={showSubmit} />
      )}
      {showSubmit && quiz.kind !== 'practical' && (
        <button type="button" className="ustaad-quiz-btn" data-testid="quiz-submit" disabled={!canSubmit || locked} aria-busy={checking || undefined} onClick={onSubmit}>
          {checking ? <Loader2 size={18} aria-hidden="true" className="u-tutor__spin" /> : <Check size={18} aria-hidden="true" />} {checking ? t('quiz.checking') : t('quiz.check')}
        </button>
      )}
      <p className="ustaad-quiz-status" role="status" data-testid="quiz-status" data-verdict={verdict ?? undefined}>
        {result && (
          <>
            {result.correct ? <Check size={16} aria-hidden="true" /> : <X size={16} aria-hidden="true" />}
            <span>{result.correct ? t('quiz.correct') : t('quiz.incorrect')}</span>
            {result.offline && <span className="ustaad-quiz-status__note"> {t('quiz.offlineCheck')}</span>}
          </>
        )}
      </p>
      {feedback}
    </section>
  );
}
