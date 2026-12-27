// A code suggestion from the tutor, shown as a preview with explicit actions (task 11.12).
// Nothing is applied until the learner presses Apply. When the editor holds code that differs from the
// topic's starter, Apply asks for confirmation first. After Apply the learner can Undo (or press Ctrl+Z in the
// editor). Dismiss hides the card. The card never changes the circuit and never completes a step.
import { useState } from 'react';
import { Check, Undo2, X } from 'lucide-react';
import type { Suggestion } from '../../hooks/useTutorChat';
import { needsApplyConfirm } from '../../core/suggestion';
import { applySuggestionCode, currentCode, restoreCode } from '../../services/suggestionApply';
import { useUstaadT } from '../../i18n/useUstaadT';

export interface SuggestionCardProps {
  suggestion: Suggestion;
  /** The topic's starter code, to decide whether Apply needs a confirmation. */
  starterCode?: string;
  onChange: (patch: Partial<Suggestion>) => void;
}

export function SuggestionCard({ suggestion, starterCode, onChange }: SuggestionCardProps) {
  const { t } = useUstaadT();
  const [confirming, setConfirming] = useState(false);
  const [problem, setProblem] = useState(false);

  const doApply = () => {
    setConfirming(false);
    const r = applySuggestionCode(suggestion.code);
    if (!r) { setProblem(true); return; }
    setProblem(false);
    onChange({ state: 'applied', before: r.before });
  };
  const onApply = () => {
    const cur = currentCode();
    if (cur !== null && starterCode !== undefined && needsApplyConfirm(cur, starterCode) && needsApplyConfirm(cur, suggestion.code)) setConfirming(true);
    else doApply();
  };
  const onUndo = () => {
    if (suggestion.before !== undefined && restoreCode(suggestion.before)) onChange({ state: 'new', before: undefined });
  };

  if (suggestion.state === 'dismissed') return null;
  return (
    <div className="u-tutor__suggest" data-testid="suggestion-card" data-state={suggestion.state} role="group" aria-label={t('tutor.suggest.title')}>
      <p className="u-tutor__suggesttitle">{t('tutor.suggest.title')}</p>
      <pre className="u-tutor__code" tabIndex={0} lang="en" translate="no" data-testid="suggestion-code"><code>{suggestion.code}</code></pre>
      {confirming && (
        <div className="u-tutor__suggestconfirm" role="alertdialog" aria-label={t('tutor.suggest.confirmTitle')} data-testid="suggestion-confirm">
          <p>{t('tutor.suggest.confirm')}</p>
          <div className="u-tutor__msgactions">
            <button type="button" className="u-tutor__msgbtn u-tutor__msgbtn--primary" data-testid="suggestion-confirm-yes" onClick={doApply}>{t('tutor.suggest.confirmYes')}</button>
            <button type="button" className="u-tutor__msgbtn" data-testid="suggestion-confirm-no" onClick={() => setConfirming(false)}>{t('tutor.suggest.confirmNo')}</button>
          </div>
        </div>
      )}
      {problem && <p className="u-tutor__note u-tutor__note--bad" role="alert">{t('tutor.suggest.noFile')}</p>}
      {suggestion.state === 'applied' ? (
        <div className="u-tutor__msgactions">
          <span className="u-tutor__suggestdone" role="status"><Check size={14} aria-hidden="true" /> {t('tutor.suggest.applied')}</span>
          <button type="button" className="u-tutor__msgbtn" data-testid="suggestion-undo" onClick={onUndo}>
            <Undo2 size={14} aria-hidden="true" /> {t('tutor.suggest.undo')}
          </button>
        </div>
      ) : (
        !confirming && (
          <div className="u-tutor__msgactions">
            <button type="button" className="u-tutor__msgbtn u-tutor__msgbtn--primary" data-testid="suggestion-apply" onClick={onApply}>
              <Check size={14} aria-hidden="true" /> {t('tutor.suggest.apply')}
            </button>
            <button type="button" className="u-tutor__msgbtn" data-testid="suggestion-dismiss" onClick={() => onChange({ state: 'dismissed' })}>
              <X size={14} aria-hidden="true" /> {t('tutor.suggest.dismiss')}
            </button>
          </div>
        )
      )}
    </div>
  );
}
