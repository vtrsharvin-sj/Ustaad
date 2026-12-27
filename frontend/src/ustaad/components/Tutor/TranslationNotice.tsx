// Status line under translated text: a small "Translating…" skeleton while loading, and, when
// translating failed, a notice that English is shown with a "Retry translation" action.
import { useUstaadT } from '../../i18n/useUstaadT';
import type { TranslationStatus } from '../../hooks/useStepTranslation';

export interface TranslationNoticeProps {
  status: TranslationStatus;
  onRetry: () => void;
  error?: string;
}

export function TranslationNotice({ status, onRetry, error }: TranslationNoticeProps) {
  const { t } = useUstaadT();
  if (status === 'loading') {
    return (
      <div className="ustaad-hint" role="status" data-testid="translation-loading">
        <span className="ustaad-spin" aria-hidden="true" /> {t('translation.loading')}
      </div>
    );
  }
  if (status === 'fallback') {
    return (
      <div className="ustaad-hint" role="status" data-testid="translation-fallback" data-error={error}>
        {t(error === 'offline' ? 'translation.offline' : 'translation.notice')}{' '}
        <button type="button" className="ustaad-link-btn" data-testid="translation-retry" onClick={onRetry}>
          {t('translation.retry')}
        </button>
      </div>
    );
  }
  return null;
}
