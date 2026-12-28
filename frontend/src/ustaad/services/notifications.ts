// Centralised notifications: one module-level store that any code (React or not) can post to, and
// one <NotificationHost> that renders it. The store owns the rules; the host only displays and
// runs the timers.
//
//  - at most MAX_VISIBLE notifications are shown; the rest wait in a FIFO queue
//  - a notification with a `key` that is already visible or queued is updated in place, not stacked
//  - auto-dismiss by severity: success/info 4s, warning 6s, error stays until dismissed
import { ustaadI18n } from '../i18n/instance';
import { isAiBlocked } from './aiStatusStore';

export type NotificationSeverity = 'success' | 'info' | 'warning' | 'error';

export interface NotificationInput {
  title: string;
  description?: string;
  severity?: NotificationSeverity;
  /** Notifications with the same key replace each other. */
  key?: string;
  /** ms until auto-dismiss; 0 keeps it until dismissed. Defaults come from the severity. */
  duration?: number;
  /** Achievement id: the host draws that badge in place of the severity icon. */
  badge?: string;
  /** Optional single action button (for example Retry). The host dismisses the notification after it runs. */
  action?: { label: string; onClick: () => void };
}

export interface NotificationItem {
  id: number;
  key: string;
  title: string;
  description?: string;
  severity: NotificationSeverity;
  duration: number;
  badge?: string;
  action?: { label: string; onClick: () => void };
  /** Bumped when a duplicate updates the item, so the host restarts its timer. */
  revision: number;
}

export interface NotificationState {
  visible: readonly NotificationItem[];
  queued: readonly NotificationItem[];
}

export const MAX_VISIBLE = 3;

export const DEFAULT_DURATION: Record<NotificationSeverity, number> = {
  success: 4000,
  info: 4000,
  warning: 6000,
  error: 0,
};

let visible: NotificationItem[] = [];
let queued: NotificationItem[] = [];
let snapshot: NotificationState = { visible, queued };
let counter = 0;
const listeners = new Set<() => void>();

function commit(): void {
  snapshot = { visible: [...visible], queued: [...queued] };
  for (const l of listeners) l();
}

function promote(): void {
  while (visible.length < MAX_VISIBLE && queued.length > 0) visible.push(queued.shift()!);
}

export const notifications = {
  /** Shows (or updates) a notification and returns its id. */
  notify(input: NotificationInput): number {
    const severity = input.severity ?? 'success';
    const duration = input.duration ?? DEFAULT_DURATION[severity];
    const key = input.key ?? `${severity}:${input.title}`;
    const existing = [...visible, ...queued].find((n) => n.key === key);
    if (existing) {
      existing.title = input.title;
      existing.description = input.description;
      existing.severity = severity;
      existing.duration = duration;
      existing.badge = input.badge;
      existing.action = input.action;
      existing.revision += 1;
      commit();
      return existing.id;
    }
    const item: NotificationItem = {
      id: ++counter,
      key,
      title: input.title,
      description: input.description,
      severity,
      duration,
      badge: input.badge,
      action: input.action,
      revision: 0,
    };
    queued.push(item);
    promote();
    commit();
    return item.id;
  },

  dismiss(id: number): void {
    const before = visible.length + queued.length;
    visible = visible.filter((n) => n.id !== id);
    queued = queued.filter((n) => n.id !== id);
    if (visible.length + queued.length === before) return;
    promote();
    commit();
  },

  dismissAll(): void {
    visible = [];
    queued = [];
    commit();
  },

  getSnapshot(): NotificationState {
    return snapshot;
  },

  subscribe(fn: () => void): () => void {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },

  // Typed helpers for the messages the app posts from non-React code.
  voiceUnavailable(onRetry?: () => void): number {
    // While the tutor's AI status card explains that the AI is unavailable, no second notice is stacked on it.
    if (isAiBlocked()) return -1;
    return notifications.notify({
      key: 'voice-unavailable',
      severity: 'warning',
      title: ustaadI18n.t('notify.voiceUnavailable'),
      description: ustaadI18n.t('notify.voiceUnavailableHint'),
      action: onRetry ? { label: ustaadI18n.t('common.retry'), onClick: onRetry } : undefined,
    });
  },
  saveFailed(): number {
    return notifications.notify({
      key: 'save-failed',
      severity: 'error',
      title: ustaadI18n.t('notify.saveFailed'),
      description: ustaadI18n.t('notify.saveFailedHint'),
    });
  },
};
