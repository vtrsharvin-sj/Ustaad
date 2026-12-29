// Feedback after a graded answer: why it is right or wrong, the related concept, the XP actually earned and the
// recommended next action. A wrong answer also gets a constructive hint and Try again / Review the concept actions.
// The XP line comes from the progress store (see services/quizXp.ts); `xp` is never assumed.
import { Award, BookOpen, RotateCcw, Sparkles } from 'lucide-react';
import type { Quiz } from '../../core/types';
import { useUstaadT } from '../../i18n/useUstaadT';
import './quiz.css';

export interface QuizFeedbackProps {
  quiz: Quiz;
  correct: boolean;
  /** XP the store awarded for this answer; 0 = already earned; null = still waiting for the store; undefined = no XP line. */
  xp?: number | null;
  /** Correct answer on the topic's final step: the next action is to finish. */
  isLast?: boolean;
  onRetry?: () => void;
  /** Navigate to the topic step that teaches the concept (a preview: it awards nothing). */
  onReview?: () => void;
  /** Ask the AI tutor why the answer was wrong; omitted when the AI is unavailable. */
  onWhy?: () => void;
  /** Overrides the recommended next action text. */
  nextText?: string;
}

export function QuizFeedback({ quiz, correct, xp, isLast, onRetry, onReview, onWhy, nextText }: QuizFeedbackProps) {
  const { t } = useUstaadT();
  const next = nextText ?? (correct ? t(isLast ? 'quiz.nextFinish' : 'quiz.nextCorrect') : t('quiz.nextRetry'));
  return (
    <div className="ustaad-feedback" data-testid="quiz-feedback" data-correct={correct} role="status" aria-live="polite" aria-label={t('quiz.feedback')}>
      {correct && quiz.explanation && (
        <p className="ustaad-feedback__row" data-testid="quiz-explanation"><strong>{t('quiz.explanationLabel')}:</strong> {quiz.explanation}</p>
      )}
      {!correct && quiz.retryHint && (
        <p className="ustaad-feedback__row" data-testid="quiz-retry-hint"><strong>{t('quiz.hintLabel')}:</strong> {quiz.retryHint}</p>
      )}
      {quiz.concept && (
        <p className="ustaad-feedback__row" data-testid="quiz-concept"><BookOpen size={16} aria-hidden="true" /> <span><strong>{t('quiz.conceptLabel')}:</strong> {quiz.concept}</span></p>
      )}
      {correct && xp !== undefined && (
        <p className="ustaad-feedback__xp" data-testid="quiz-xp" data-xp={xp === null ? 'pending' : xp}>
          <Award size={16} aria-hidden="true" />
          {xp === null ? t('quiz.xpPending') : xp > 0 ? t('quiz.xpEarned', { xp }) : t('quiz.xpAlready')}
        </p>
      )}
      <p className="ustaad-feedback__row ustaad-feedback__next" data-testid="quiz-next-action"><strong>{t('quiz.nextLabel')}:</strong> {next}</p>
      {!correct && (onRetry || onReview || onWhy) && (
        <div className="ustaad-feedback__actions">
          {onRetry && <button type="button" className="ustaad-quiz-btn" data-testid="quiz-retry" onClick={onRetry}><RotateCcw size={18} aria-hidden="true" /> {t('quiz.tryAgain')}</button>}
          {onReview && <button type="button" className="ustaad-quiz-btn ustaad-quiz-btn--secondary" data-testid="quiz-review" onClick={onReview}><BookOpen size={18} aria-hidden="true" /> {t('quiz.reviewConcept')}</button>}
          {onWhy && <button type="button" className="ustaad-quiz-btn ustaad-quiz-btn--secondary" data-testid="quiz-why" onClick={onWhy}><Sparkles size={18} aria-hidden="true" /> {t('quiz.whyWrong')}</button>}
        </div>
      )}
    </div>
  );
}
