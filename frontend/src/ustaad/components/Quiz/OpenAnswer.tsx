// Open answer: a labelled textarea. Enter submits (Shift+Enter adds a line). A voice transcript is put into the box
// by the host (focusToken moves focus to it).
import { useEffect, useId, useRef } from 'react';
import { useUstaadT } from '../../i18n/useUstaadT';
import type { QuestionProps } from './shared';
export function OpenAnswer({ value, onChange, onSubmit, disabled, verdict, focusToken }: QuestionProps) {
  const { t } = useUstaadT();
  const id = useId();
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (focusToken) ref.current?.focus();
  }, [focusToken]);
  return (
    <div className="u-tutor__quiz ustaad-quiz-field">
      <label htmlFor={id} className="ustaad-quiz-label u-tutor__label">{t('quiz.answerLabel')}</label>
      <textarea
        id={id}
        ref={ref}
        className="ustaad-quiz-input u-tutor__quizinput"
        value={value}
        rows={3}
        disabled={disabled}
        placeholder={t('quiz.answerPlaceholder')}
        data-verdict={verdict ?? undefined}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            onSubmit?.();
          }
        }}
      />
      <p className="u-tutor__fieldhint">{t('quiz.answerHintVoice')}</p>
    </div>
  );
}
