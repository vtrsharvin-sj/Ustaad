// Achievement-unlocked card (task 13.9). Two uses:
//  - as a notification: `notifyAchievementUnlocked` posts through the central notification service,
//    and the host draws the badge in the toast (stacking, dedup and timing are the service's rules)
//  - inline: a compact badge + name + condition row, used by the topic-complete screen
import { ACHIEVEMENTS, type AchievementId } from '../../core/gamification';
import { AchievementBadge } from '../../design/badges';
import { useUstaadT } from '../../i18n/useUstaadT';
import { ustaadI18n } from '../../i18n/instance';
import { notifications } from '../../services/notifications';
import './celebration.css';

export function AchievementUnlocked({ id, inline = false }: { id: AchievementId; inline?: boolean }) {
  const { t } = useUstaadT();
  const def = ACHIEVEMENTS.find((a) => a.id === id);
  if (!def) return null;
  return (
    <div className={`u-ach${inline ? ' u-ach--inline' : ''}`} data-testid="achievement-unlocked" data-achievement={id}>
      <AchievementBadge id={id} earned size={inline ? 40 : 48} />
      <div className="u-ach__text">
        <div className="u-ach__name">{t(def.nameKey)}</div>
        <div className="u-ach__cond">{t(def.conditionKey)}</div>
      </div>
    </div>
  );
}

/** Posts the "achievement unlocked" notification for a real, newly earned achievement. Returns its id, or -1 for an unknown achievement. */
export function notifyAchievementUnlocked(id: string, t: (key: string, o?: Record<string, unknown>) => string = (k, o) => ustaadI18n.t(k, o) as string): number {
  const def = ACHIEVEMENTS.find((a) => a.id === id);
  if (!def) return -1;
  return notifications.notify({
    key: `achievement-${id}`,
    title: t('progress.achievementUnlocked', { name: t(def.nameKey) }),
    description: t(def.conditionKey),
    severity: 'success',
    badge: def.id,
  });
}
