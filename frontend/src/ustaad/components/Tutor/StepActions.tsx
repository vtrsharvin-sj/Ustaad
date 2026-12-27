// The step's controls, pinned under the scrolling content so the next action is always in reach:
//   one main button (Got it / Check my circuit / Check answer / Run / Next), then Previous and Next or Preview.
// Next stays "Preview next step" until the step's real objective is met; previewing never awards anything.
import { ArrowLeft, ArrowRight, Check, Loader2, Play, ShieldCheck } from 'lucide-react';
import type { PrimaryActionId } from '../../core/tutorActions';
import { useUstaadT } from '../../i18n/useUstaadT';

export interface StepActionsProps {
  primary: PrimaryActionId;
  /** Label key for Next: preview while the objective is unmet, finish on the last step. */
  nextKind: 'next' | 'preview' | 'finish';
  hasPrev: boolean;
  /** Next/Preview may be used (quiz steps need an answer first). */
  canAdvance: boolean;
  busy: boolean;
  /** The main button cannot be used right now. */
  primaryDisabled: boolean;
  checking: boolean;
  onPrimary: () => void;
  onPrev: () => void;
  onNext: () => void;
}

export function StepActions(p: StepActionsProps) {
  const { t } = useUstaadT();
  const nextLabel = t(p.nextKind === 'preview' ? 'tutor.preview' : p.nextKind === 'finish' ? 'tutor.finish' : 'tutor.next');
  const primaryIsNext = p.primary === 'next';
  const primaryLabel: Record<Exclude<PrimaryActionId, 'next'>, string> = {
    gotIt: t('tutor.gotIt'),
    checkCircuit: t('tutor.checkCircuit'),
    checkAnswer: p.checking ? t('tutor.checkingAnswer') : t('tutor.checkAnswer'),
    run: t('tutor.run'),
  };
  const testId = { gotIt: 'got-it', checkCircuit: 'check-circuit', checkAnswer: 'check-answer', run: 'run-step' } as const;
  const Icon = { gotIt: Check, checkCircuit: ShieldCheck, checkAnswer: p.checking ? Loader2 : Check, run: Play } as const;
  return (
    <div className="u-tutor__actions" role="group" aria-label={t('tutor.stepsNav')}>
      {!primaryIsNext && (() => {
        const id = p.primary as Exclude<PrimaryActionId, 'next'>;
        const I = Icon[id];
        return (
          <button type="button" className="ustaad-next-btn u-tutor__primary" data-testid={testId[id]} onClick={p.onPrimary} disabled={p.primaryDisabled} aria-busy={p.checking || undefined}>
            <I size={18} aria-hidden="true" className={p.checking && id === 'checkAnswer' ? 'u-tutor__spin' : undefined} /> {primaryLabel[id]}
          </button>
        );
      })()}
      <div className="u-tutor__navrow">
        {p.hasPrev ? (
          <button type="button" className="u-tutor__nav u-tutor__nav--prev" data-testid="prev-step" onClick={p.onPrev}>
            <ArrowLeft size={16} aria-hidden="true" /> {t('tutor.prev')}
          </button>
        ) : <span />}
        {p.canAdvance && (
          primaryIsNext ? (
            <button type="button" className="ustaad-next-btn u-tutor__primary u-tutor__primary--next" data-testid="next-step" onClick={p.onNext} disabled={p.busy}>
              {nextLabel} <ArrowRight size={18} aria-hidden="true" />
            </button>
          ) : (
            <button type="button" className="u-tutor__nav u-tutor__nav--next" data-testid="next-step" onClick={p.onNext} disabled={p.busy}>
              {nextLabel} <ArrowRight size={16} aria-hidden="true" />
            </button>
          )
        )}
      </div>
    </div>
  );
}
