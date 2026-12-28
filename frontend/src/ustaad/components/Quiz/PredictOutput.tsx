// Predict the output: the code is in the prompt (shown in a code block); the learner picks an option or types the
// output. Typed answers are compared after whitespace, case and numeric normalisation.
import { useId } from 'react';
import { useUstaadT } from '../../i18n/useUstaadT';
import { ChoiceList } from './ChoiceList';
import type { QuestionProps } from './shared';
export function PredictOutput({ quiz, value, onChange, onSubmit, disabled, verdict, promptId }: QuestionProps) {
  const { t } = useUstaadT();
  const id = useId();
  if (quiz.options?.length) {
    return <ChoiceList options={quiz.options} value={value} onChange={onChange} labelledBy={promptId} disabled={disabled} verdict={verdict} mono />;
  }
  return (
    <div className="ustaad-quiz-field">
      <label htmlFor={id} className="ustaad-quiz-label">{t('quiz.yourOutput')}</label>
      <input
        id={id}
        className="ustaad-quiz-text ustaad-mono"
        type="text"
        autoComplete="off"
        spellCheck={false}
        value={value}
        disabled={disabled}
        placeholder={t('quiz.outputPlaceholder')}
        data-verdict={verdict ?? undefined}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onSubmit?.(); } }}
      />
    </div>
  );
}
