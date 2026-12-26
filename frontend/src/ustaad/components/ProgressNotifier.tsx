import { useEffect } from 'react';
import { useToast } from '../design/components/Toast';
import { useUstaadT } from '../i18n/useUstaadT';
import { progressStore } from '../services/progressStore';

/**
 * Toasts "+N XP" and "Level N unlocked" when the progress store reports a real new award.
 * Nothing is shown on load, on reload, or when an event was already recorded.
 */
export function ProgressNotifier() {
  const toast = useToast();
  const { t } = useUstaadT();
  useEffect(() => {
    void progressStore.init();
    return progressStore.onAward((award) => {
      if (award.xp > 0) {
        toast.show({ title: t('progress.xpEarned', { count: award.xp }), variant: 'success', duration: 3000 });
      }
      for (const level of award.levelsUnlocked) {
        toast.show({
          title: t('progress.levelUnlocked', { level }),
          description: t('progress.levelUnlockedHint'),
          variant: 'success',
        });
      }
    });
  }, [toast, t]);
  return null;
}
