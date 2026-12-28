import { useEffect } from 'react';
import { notifyAchievementUnlocked } from './Celebration/AchievementUnlocked';
import { useUstaadT } from '../i18n/useUstaadT';
import { notifications } from '../services/notifications';
import { progressStore } from '../services/progressStore';

/**
 * Posts "+N XP" and "Module N unlocked" when the progress store reports a real new award. Nothing is
 * shown on load, on reload, or when an event was already recorded. Messages go through the central
 * notification service.
 */
export function ProgressNotifier() {
  const { t } = useUstaadT();
  useEffect(() => {
    void progressStore.init();
    let lastXpToast: number | null = null;
    return progressStore.onAward((award) => {
      // When this award completes a topic, the topic-complete screen shows the topic's whole XP total.
      // A toast with only the last batch (for example "+35" of 50) would contradict it, so skip the toast.
      if (award.lessonsCompleted.length > 0 && lastXpToast !== null) {
        notifications.dismiss(lastXpToast);
        lastXpToast = null;
      }
      if (award.xp > 0 && award.lessonsCompleted.length === 0) {
        lastXpToast = notifications.notify({ key: 'xp', title: t('progress.xpEarned', { count: award.xp }), severity: 'success' });
      }
      for (const id of award.achievements) notifyAchievementUnlocked(id, t);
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

  // Workspace save failures are announced by services/saveNotices.ts (the autosave engines report there,
  // with an Export action and the full-disk message), so they are not announced a second time here.
  return null;
}
