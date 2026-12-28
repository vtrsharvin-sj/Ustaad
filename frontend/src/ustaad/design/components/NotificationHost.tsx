import React, { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { I18nextProvider } from 'react-i18next';
import { ustaadI18n } from '../../i18n/instance';
import { useUstaadT } from '../../i18n/useUstaadT';
import { notifications, type NotificationItem, type NotificationSeverity } from '../../services/notifications';
import { ACHIEVEMENTS } from '../../core/gamification';
import { AchievementBadge } from '../badges';
import { IconButton } from './IconButton';
import { cx } from './util';

const ICONS: Record<NotificationSeverity, React.ReactNode> = {
  success: <CheckCircle2 size={18} />,
  warning: <AlertTriangle size={18} />,
  error: <XCircle size={18} />,
  info: <Info size={18} />,
};

const NotificationView: React.FC<{ item: NotificationItem }> = ({ item }) => {
  const { t } = useUstaadT();
  const [paused, setPaused] = useState(false);
  const { id, duration, revision } = item;
  const badgeId = ACHIEVEMENTS.find((a) => a.id === item.badge)?.id;

  // The timer restarts when a duplicate updates the item (revision) and while hover/focus ends.
  useEffect(() => {
    if (duration <= 0 || paused) return;
    const timer = setTimeout(() => notifications.dismiss(id), duration);
    return () => clearTimeout(timer);
  }, [id, duration, revision, paused]);

  return (
    <div
      className={cx('uc uc-toast', `uc-toast--${item.severity}`)}
      role={item.severity === 'error' ? 'alert' : 'status'}
      data-notification-key={item.key}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {badgeId ? (
        <AchievementBadge id={badgeId} earned size={36} className="uc-toast__badge" />
      ) : (
        <span className="uc-toast__icon" aria-hidden="true">{ICONS[item.severity]}</span>
      )}
      <div className="uc-toast__text">
        <div className="uc-toast__title">{item.title}</div>
        {item.description && <div className="uc-toast__desc">{item.description}</div>}
        {item.action && (
          <button
            type="button"
            className="uc-toast__action"
            onClick={() => { notifications.dismiss(id); item.action!.onClick(); }}
          >
            {item.action.label}
          </button>
        )}
      </div>
      <IconButton
        className="uc-toast__close"
        label={t('common.close')}
        icon={<X size={16} />}
        onClick={() => notifications.dismiss(id)}
        noTooltip
      />
    </div>
  );
};

/** Bottom edge of the page's top bar (workspace header, shell header or Velxio's app header). */
function topBarBottom(): number | null {
  const bar = document.querySelector<HTMLElement>('[data-testid="workspace-topbar"], header');
  if (!bar) return null;
  const r = bar.getBoundingClientRect();
  if (r.top > 1 || r.height === 0 || r.bottom > window.innerHeight * 0.4) return null;
  return Math.ceil(r.bottom);
}

function Region() {
  const { t } = useUstaadT();
  const { visible } = useSyncExternalStore(notifications.subscribe, notifications.getSnapshot, notifications.getSnapshot);
  const ref = useRef<HTMLDivElement>(null);

  // Keep notifications below whatever top bar the current page has, so they never cover its controls
  // (Run, language, help). Re-measured when notifications appear and when the window resizes.
  const hasAny = visible.length > 0;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !hasAny) return;
    const place = () => {
      const bottom = topBarBottom();
      el.style.setProperty('--u-notify-top', `${(bottom ?? 56) + 8}px`);
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [hasAny]);

  return (
    // Always mounted, so assistive tech registers it before the first notification arrives.
    <div ref={ref} className="uc uc-toasts" role="region" aria-label={t('common.notifications')} data-testid="notification-host">
      {/* Persistent polite live region; errors inside it use role=alert, which announces at once. */}
      <div aria-live="polite" aria-atomic="false" style={{ display: 'contents' }}>
        {visible.map((n) => <NotificationView key={n.id} item={n} />)}
      </div>
    </div>
  );
}

/**
 * Renders the notification store. Mount it once per app tree. It brings its own i18n scope, so it
 * also works outside the Ustaad shell (the /editor dock).
 */
export const NotificationHost: React.FC = () => {
  if (typeof document === 'undefined') return null;
  return createPortal(
    <I18nextProvider i18n={ustaadI18n}><Region /></I18nextProvider>,
    document.body,
  );
};
