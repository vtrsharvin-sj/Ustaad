import { History } from 'lucide-react';
import { Button } from '../../design/components/Button';
import { useUstaadT } from '../../i18n/useUstaadT';
import { useRecoveryOffer, type RecoveryKind } from '../../services/recovery';
import './RecoveryBanner.css';

/**
 * "We found unsaved changes": shown when a workspace opens and a crash-safe copy differs from what was saved.
 * It does not block the editor. Nothing is deleted until the learner picks Discard.
 */
export function RecoveryBanner({ kind, id }: { kind: RecoveryKind; id: string }) {
  const { t, lng } = useUstaadT();
  const offer = useRecoveryOffer(kind, id);
  if (!offer) return null;
  let when = offer.at;
  try {
    when = new Date(offer.at).toLocaleString(lng);
  } catch {
    /* keep the raw text */
  }
  return (
    <div className="u-recovery" role="region" aria-label={t('autosave.recoveryLabel')} data-testid="recovery-banner">
      <History size={16} aria-hidden="true" />
      <span className="u-recovery__text">{t('autosave.recoveryBody', { when })}</span>
      <span className="u-recovery__actions">
        <Button variant="primary" onClick={offer.restore} data-testid="recovery-restore">
          {t('autosave.restore')}
        </Button>
        <Button variant="ghost" onClick={offer.discard} data-testid="recovery-discard">
          {t('autosave.discard')}
        </Button>
      </span>
    </div>
  );
}
