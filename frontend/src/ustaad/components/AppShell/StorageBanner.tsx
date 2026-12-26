import { TriangleAlert } from 'lucide-react';
import { useStorageMode } from '../../hooks/useShellState';
import { useUstaadT } from '../../i18n/useUstaadT';

/** Persistent warning when IndexedDB is unavailable and progress lives in memory only. */
export function StorageBanner() {
  const mode = useStorageMode();
  const { t } = useUstaadT();
  if (mode !== 'memory') return null;
  return (
    <div role="status" className="u-banner u-banner--warn">
      <TriangleAlert size={16} aria-hidden="true" />
      <span>{t('storage.warning')}</span>
    </div>
  );
}
