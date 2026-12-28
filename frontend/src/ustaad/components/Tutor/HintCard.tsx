// Progressive hints for the current step (task 9.12). Three hints, then an explicit,
// separately confirmed "Show solution". Revealing the solution marks the step assisted.
import { useMemo, useState, useSyncExternalStore } from 'react';
import type { LessonV2 } from '../../core/types';
import { stepOffersHints, MAX_HINT_LEVEL } from '../../core/hintMachine';
import { hintSession } from '../../services/hintSession';
import { useWiringDifficulty } from '../../services/wiringGuidance';
import { useUstaadT } from '../../i18n/useUstaadT';
import { useTranslatedText } from '../../hooks/useStepTranslation';
import { TranslationNotice } from './TranslationNotice';
import { bundledHintText, type CircuitTextLang } from '../../lessons/circuitText';
import './HintCard.css';

const FULL_XP = 5;
const ASSISTED_XP = 2;

export interface HintCardProps {
  lesson: LessonV2;
  step: number;
  /** The step objective is already met: nothing left to hint at. */
  done?: boolean;
  disabled?: boolean;
  /** Hint session to use; the shared one by default (tests inject their own). */
  hints?: typeof hintSession;
}

/** One shown hint or solution, translated on demand (only text the learner has opened is translated). */
function TranslatedLine({ text, className, bundled }: { text: string; className?: string; bundled?: string }) {
  const tr = useTranslatedText(text, { bundled });
  return (
    <>
      <span className={className}>{tr.text}</span>
      {tr.status === 'fallback' && <TranslationNotice status="fallback" error={tr.error} onRetry={tr.retry} />}
    </>
  );
}

export function HintCard({ lesson, step, done = false, disabled = false, hints = hintSession }: HintCardProps) {
  const { t, lng } = useUstaadT();
  // Wire-step hints and solutions have hand-written Hindi and Tamil (task 22.6); other text is translated at runtime.
  const bundled = (english: string) => bundledHintText(lesson.id, step, english, lng as CircuitTextLang);
  useSyncExternalStore(hints.subscribe, hints.getSnapshot, hints.getSnapshot);
  const [confirming, setConfirming] = useState(false);
  const content = useMemo(() => hints.content(lesson, step), [hints, lesson, step]);
  const st = hints.get(lesson.id, step);
  const stepData = lesson.steps[step];
  // Wire steps follow the wiring difficulty (Challenge: no hints until the circuit is checked). Hints already shown stay.
  const wiring = useWiringDifficulty(lesson.id, step, st.level);
  const gated = stepData?.type === 'wire' && wiring.guidance.hintsAllowed === 0;
  // A confirmation belongs to one step; leaving the step abandons it.
  const confirmingHere = confirming && st.level === MAX_HINT_LEVEL && !st.solutionShown;

  if (!stepOffersHints(stepData) || !content) return null;
  if (done && st.level === 0) return null;

  const shown = content.hints.slice(0, st.level);
  const nextLevel = st.level + 1;
  const limitReached = gated || st.level >= wiring.guidance.hintsAllowed;

  return (
    <section className="ustaad-hintcard" aria-label={t('hint.region')} data-testid="hint-card">
      {shown.length > 0 && (
        <ol className="ustaad-hintcard__list">
          {shown.map((text, i) => (
            <li key={i} className="ustaad-hintcard__item" data-testid={`hint-${i + 1}`}>
              <span className="ustaad-hintcard__badge">{t('hint.level', { level: i + 1, max: MAX_HINT_LEVEL })}</span>
              <TranslatedLine text={text} bundled={bundled(text)} className="ustaad-hintcard__text" />
            </li>
          ))}
        </ol>
      )}
      {st.level === MAX_HINT_LEVEL && !st.solutionShown && (
        <p className="ustaad-hintcard__look" data-testid="hint-look">{t('hint.look')}</p>
      )}

      {st.solutionShown && (
        <div className="ustaad-hintcard__solution" data-testid="hint-solution" role="status">
          <strong>{t('hint.solution')}</strong>
          <span className="ustaad-hintcard__assisted">{t('hint.assisted')}</span>
          <p className="ustaad-hintcard__solution-text"><TranslatedLine text={content.solution} bundled={bundled(content.solution)} /></p>
        </div>
      )}

      {!done && !st.solutionShown && !confirmingHere && (
        <div className="ustaad-hintcard__actions">
          {st.level < MAX_HINT_LEVEL ? (
            <button
              type="button"
              className="ustaad-chip-btn"
              data-testid="hint-button"
              disabled={disabled || limitReached}
              onClick={() => hints.request(lesson, step)}
            >
              {st.level === 0
                ? t('hint.ask')
                : t('hint.next')}
              {' '}
              <span aria-hidden="true">({nextLevel}/{MAX_HINT_LEVEL})</span>
            </button>
          ) : (
            <button
              type="button"
              className="ustaad-chip-btn ustaad-hintcard__solution-btn"
              data-testid="show-solution"
              disabled={disabled || gated}
              onClick={() => setConfirming(true)}
            >
              {t('hint.show')}
            </button>
          )}
        </div>
      )}

      {!done && !st.solutionShown && gated && (
        <p className="ustaad-hintcard__off" data-testid="hint-off">{t('hint.offChallenge')}</p>
      )}

      {confirmingHere && (
        <div className="ustaad-hintcard__confirm" role="alertdialog" aria-labelledby="hint-confirm-title" data-testid="hint-confirm">
          <strong id="hint-confirm-title">{t('hint.confirmTitle')}</strong>
          <p>{t('hint.confirmBody', { xp: ASSISTED_XP, full: FULL_XP })}</p>
          <div className="ustaad-hintcard__actions">
            <button
              type="button"
              className="ustaad-chip-btn ustaad-hintcard__confirm-yes"
              data-testid="confirm-solution"
              onClick={() => {
                hints.reveal(lesson, step);
                setConfirming(false);
              }}
            >
              {t('hint.confirmYes')}
            </button>
            <button type="button" className="ustaad-chip-btn" data-testid="cancel-solution" onClick={() => setConfirming(false)}>
              {t('hint.confirmNo')}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

