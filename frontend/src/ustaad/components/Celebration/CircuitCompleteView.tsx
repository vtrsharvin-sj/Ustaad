// View of the circuit-complete celebration (task 9.15): a compact, non-blocking card in the tutor step
// area plus a brief spark burst on the canvas. Under reduced motion the burst is not drawn and the card
// keeps its static check mark. Pure view: the connected component supplies the state and the actions.
import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Play, X } from 'lucide-react';
import type { Celebration } from '../../services/circuitCelebration';
import { useUstaadT } from '../../i18n/useUstaadT';
import { useTranslatedText } from '../../hooks/useStepTranslation';
import { TranslationNotice } from '../Tutor/TranslationNotice';
import { getCircuitExplain } from '../../lessons/circuitExplain';
import { bundledExplainText, type CircuitTextLang } from '../../lessons/circuitText';
import './CircuitComplete.css';

export const BURST_MS = 600;

/** A labelled explanation paragraph; the authored English text is translated into the active language. */
function Explain({ label, text, testId, bundled }: { label: string; text: string; testId: string; bundled?: string }) {
  const tr = useTranslatedText(text, { bundled });
  return (
    <p className="ucc__text" data-testid={testId}>
      <strong>{label}: </strong>
      {tr.text}
      {tr.status === 'fallback' && <TranslationNotice status="fallback" error={tr.error} onRetry={tr.retry} />}
    </p>
  );
}
const RAYS = 12;

/** Radiating lines from a point; removes itself after BURST_MS. Decorative. */
export function SparkBurst({ x, y, onDone }: { x: number; y: number; onDone: () => void }) {
  useEffect(() => {
    const h = setTimeout(onDone, BURST_MS);
    return () => clearTimeout(h);
  }, [onDone]);
  return createPortal(
    <svg className="ucc-burst" aria-hidden="true" data-testid="spark-burst" style={{ left: x - 60, top: y - 60 }} width="120" height="120" viewBox="-60 -60 120 120">
      {Array.from({ length: RAYS }, (_, i) => (
        <g key={i} transform={`rotate(${(360 / RAYS) * i})`}>
          <line className="ucc-ray" x1="14" y1="0" x2="34" y2="0" />
        </g>
      ))}
    </svg>,
    document.body,
  );
}

export interface CircuitCompleteViewProps {
  /** The open celebration, or null. */
  celebration: Celebration | null;
  lessonId: string;
  step: number;
  reducedMotion: boolean;
  /** Where the burst starts, in screen pixels. */
  anchor: () => { x: number; y: number };
  onRun: () => void;
  onDismiss: () => void;
}

/** Renders nothing unless a celebration is open for exactly this step. */
export function CircuitCompleteView({ celebration: c, lessonId, step, reducedMotion, anchor, onRun, onDismiss }: CircuitCompleteViewProps) {
  const { t, lng } = useUstaadT();
  const [burst, setBurst] = useState<{ id: number; x: number; y: number } | null>(null);
  const endBurst = useCallback(() => setBurst(null), []);
  const id = c && c.lessonId === lessonId && c.step === step ? c.id : null;

  // One burst per celebration, positioned when it starts.
  useEffect(() => {
    if (id === null || reducedMotion) {
      setBurst(null);
      return;
    }
    setBurst({ id, ...anchor() });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new celebration replays the burst
  }, [id, reducedMotion]);

  // The card sits below the checklist; bring it into view when it opens.
  useEffect(() => {
    if (id === null) return;
    const el = document.querySelector('[data-testid="circuit-complete"]');
    if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest', behavior: reducedMotion ? 'auto' : 'smooth' });
  }, [id, reducedMotion]);

  if (!c || id === null) return null;
  // Hand-written Hindi and Tamil for the authored explanation (task 22.6); anything else is translated at runtime.
  const local = (english: string) => bundledExplainText(lessonId, step, english, lng as CircuitTextLang, getCircuitExplain(lessonId, step));
  const status = c.stage === 'lit' ? t('celebration.lit') : c.stage === 'running' ? t('celebration.running') : null;

  return (
    <>
      {burst && burst.id === id && <SparkBurst key={burst.id} x={burst.x} y={burst.y} onDone={endBurst} />}
      <section className="ucc" data-testid="circuit-complete" data-stage={c.stage} aria-live="polite" aria-label={t('celebration.title')}>
        <header className="ucc__head">
          <span className="ucc__check" data-testid="celebration-check" aria-hidden="true">
            <Check size={16} strokeWidth={3} />
          </span>
          <h3 className="ucc__title">{t('celebration.title')}</h3>
          {c.xp > 0 && (
            <span className="ucc__xp" data-testid="celebration-xp">
              {t('celebration.xp', { count: c.xp })}
            </span>
          )}
          <button type="button" className="ucc__close" aria-label={t('celebration.dismiss')} onClick={onDismiss}>
            <X size={16} aria-hidden="true" />
          </button>
        </header>
        {c.why && <Explain label={t('celebration.why')} text={c.why} testId="celebration-why" bundled={local(c.why)} />}
        {c.expected && <Explain label={t('celebration.expected')} text={c.expected} testId="celebration-expected" bundled={local(c.expected)} />}
        {c.stage === 'celebrating' ? (
          <button type="button" className="ucc__run" data-testid="celebration-run" onClick={onRun}>
            <Play size={16} aria-hidden="true" />
            {t('celebration.run')}
          </button>
        ) : (
          status && (
            <p className="ucc__status" data-testid="celebration-status" role="status">
              {status}
            </p>
          )
        )}
      </section>
    </>
  );
}

