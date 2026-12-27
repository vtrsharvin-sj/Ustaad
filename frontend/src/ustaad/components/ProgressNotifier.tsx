import { useEffect } from 'react';
import { useUstaadT } from '../i18n/useUstaadT';
import { notifications } from '../services/notifications';
import { progressStore } from '../services/progressStore';
import { saveStatus } from '../services/saveStatus';

/**
 * Posts "+N XP" and "Module N unlocked" when the progress store reports a real new award, and an
 * error when saving fails. Nothing is shown on load, on reload, or when an event was already
 * recorded. Messages go through the central notification service.
 */
export function ProgressNotifier() {
  const { t } = useUstaadT();
  useEffect(() => {
    void progressStore.init();
    return progressStore.onAward((award) => {
      if (award.xp > 0) {
        notifications.notify({ key: 'xp', title: t('progress.xpEarned', { count: award.xp }), severity: 'success' });
      }
      for (const level of award.levelsUnlocked) {
        notifications.notify({
          key: `unlock-${level}`,
          title: t('progress.levelUnlocked', { level }),
          description: t('progress.levelUnlockedHint'),
          severity: 'success',
        });
      }
    });
  }, [t]);

  useEffect(() => {
    let last = saveStatus.get();
    return saveStatus.subscribe(() => {
      const now = saveStatus.get();
      if (now === 'error' && last !== 'error') notifications.saveFailed();
      last = now;
    });
  }, []);
  return null;
}
