// The answer box of an open quiz question. Enter submits (Shift+Enter adds a line); the Check answer button is the
// step's main action in StepActions.
import { useEffect, useId, useRef } from 'react';
import { useUstaadT } from '../../i18n/useUstaadT';

export interface QuizAnswerProps {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  checking: boolean;
  /** Changes when a voice transcript was put in the box; the box takes focus. */
  focusToken?: number;
}

export function QuizAnswer({ value, onChange, onSubmit, checking, focusToken }: QuizAnswerProps) {
  const { t } = useUstaadT();
  const id = useId();
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (focusToken) ref.current?.focus();
  }, [focusToken]);
  return (
    <div className="u-tutor__quiz">
      <label htmlFor={id} className="u-tutor__label">{t('tutor.quizLabel')}</label>
      <textarea
        id={id}
        ref={ref}
        className="ustaad-quiz-input u-tutor__quizinput"
        value={value}
        rows={3}
        disabled={checking}
        placeholder={t('tutor.quizPlaceholder')}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            onSubmit();
          }
        }}
      />
      <p className="u-tutor__fieldhint">{t('tutor.quizHintVoice')}</p>
    </div>
  );
}
