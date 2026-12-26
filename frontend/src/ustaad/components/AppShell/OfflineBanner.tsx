import { WifiOff } from 'lucide-react';
import { useOnline } from '../../hooks/useOnline';
import { useUstaadT } from '../../i18n/useUstaadT';

/** Shown while the browser is offline. Local features keep working. */
export function OfflineBanner() {
  const online = useOnline();
  const { t } = useUstaadT();
  if (online) return null;
  return (
    <div role="status" className="u-banner">
      <WifiOff size={16} aria-hidden="true" />
      <span>{t('offline.banner')}</span>
    </div>
  );
}
