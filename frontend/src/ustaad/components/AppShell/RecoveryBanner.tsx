import { TriangleAlert } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { useUstaadT } from '../../i18n/useUstaadT';
import { getRecoveryState, subscribeRecovery } from '../../services/storage/migrations';

/** Non-blocking notice when saved progress could not be migrated or read. Nothing was modified. */
export function RecoveryBanner() {
  const recovery = useSyncExternalStore(subscribeRecovery, getRecoveryState, () => null);
  const { t } = useUstaadT();
  if (!recovery) return null;
  const raw = recovery.raw;
  const download = () => {
    if (raw === null) return;
    const url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ustaad-progress-raw.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div role="status" className="u-banner u-banner--warn">
      <TriangleAlert size={16} aria-hidden="true" />
      <span>
        <strong>{t('progress.recoveryTitle')}.</strong> {t('progress.recoveryBody')}
      </span>
      {raw !== null && (
        <button type="button" className="u-banner__action" onClick={download}>
          {t('progress.downloadRaw')}
        </button>
      )}
    </div>
  );
}
