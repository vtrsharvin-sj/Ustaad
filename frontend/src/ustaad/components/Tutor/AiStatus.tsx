// The one notice for "the AI tutor cannot be used right now". Chat, voice, translation and quiz-grading failures
// all end up in the shared AI status store; this card is its only persistent display (toasts for the same cause
// are suppressed while it shows). It is calm on purpose: it says why, offers "Check again", and reminds the
// learner that topics, circuit checks, hints and quizzes do not need the AI.
import { useEffect, useState } from 'react';
import { Bot, ChevronDown, ChevronUp, Loader2, RefreshCw, WifiOff } from 'lucide-react';
import type { AiStatus as AiStatusValue } from '../../services/aiStatusStore';
import { aiNoticeVariant, type AiNoticeVariant } from '../../services/aiStatus';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useUstaadT } from '../../i18n/useUstaadT';

const TITLE: Record<AiNoticeVariant, string> = {
  credits: 'unavailable',
  auth: 'unavailable',
  unreachable: 'unavailable',
  offline: 'offline',
  rateLimited: 'rateLimited',
  notConfigured: 'notConfigured',
};

export interface AiStatusProps {
  status: AiStatusValue;
  /** Runs /health again. */
  onCheck: () => Promise<void>;
}

/** Seconds left until `until` (epoch ms), counting down once a second. */
function useCountdown(until: number | undefined): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return;
    const first = setTimeout(() => setNow(Date.now()), 0); // a new wait: refresh the clock at once
    const h = setInterval(() => setNow(Date.now()), 1000);
    return () => { clearTimeout(first); clearInterval(h); };
  }, [until]);
  if (!until) return 0;
  return Math.max(0, Math.ceil((until - now) / 1000));
}

export function AiStatus({ status, onCheck }: AiStatusProps) {
  const { t } = useUstaadT();
  const [checking, setChecking] = useState(false);
  const [open, setOpen] = useState(false);
  const phone = useMediaQuery('(max-width: 767px)');
  const variant = aiNoticeVariant(status);
  const until = status.state === 'unavailable' ? status.until : undefined;
  const seconds = useCountdown(until);
  if (!variant) return null;
  const Icon = variant === 'offline' ? WifiOff : Bot;
  const check = async () => {
    setChecking(true);
    try { await onCheck(); } finally { setChecking(false); }
  };
  const checkBtn = (
    <button type="button" className="u-aistatus__btn" data-testid="ai-check-again" onClick={() => void check()} disabled={checking}>
      {checking ? <Loader2 size={14} className="u-tutor__spin" aria-hidden="true" /> : <RefreshCw size={14} aria-hidden="true" />}{' '}
      {checking ? t('ai.notice.checking') : t('ai.retry')}
    </button>
  );
  if (phone) {
    // One line on a phone; the explanation expands on demand.
    return (
      <div className="u-aistatus u-aistatus--compact" role="status" data-testid="ai-status-notice" data-variant={variant}>
        <Icon size={18} className="u-aistatus__icon" aria-hidden="true" />
        <p className="u-aistatus__title">{t(`ai.notice.title.${TITLE[variant]}`)}</p>
        {checkBtn}
        <button type="button" className="u-aistatus__toggle" aria-expanded={open} aria-label={t(open ? 'ai.notice.less' : 'ai.notice.more')} data-testid="ai-status-toggle" onClick={() => setOpen((v) => !v)}>
          {open ? <ChevronUp size={18} aria-hidden="true" /> : <ChevronDown size={18} aria-hidden="true" />}
        </button>
        {open && (
          <div className="u-aistatus__more">
            <p className="u-aistatus__body">{t(`ai.notice.body.${variant}`, { seconds })}</p>
            <p className="u-aistatus__reassure">{t('ai.notice.reassure')}</p>
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="u-aistatus" role="status" data-testid="ai-status-notice" data-variant={variant}>
      <Icon size={18} className="u-aistatus__icon" aria-hidden="true" />
      <div className="u-aistatus__text">
        <p className="u-aistatus__title">{t(`ai.notice.title.${TITLE[variant]}`)}</p>
        <p className="u-aistatus__body">{t(`ai.notice.body.${variant}`, { seconds })}</p>
        <p className="u-aistatus__reassure">{t('ai.notice.reassure')}</p>
      </div>
      <button type="button" className="u-aistatus__btn" data-testid="ai-check-again" onClick={() => void check()} disabled={checking}>
        {checking ? <Loader2 size={14} className="u-tutor__spin" aria-hidden="true" /> : <RefreshCw size={14} aria-hidden="true" />}{' '}
        {checking ? t('ai.notice.checking') : t('ai.retry')}
      </button>
    </div>
  );
}
