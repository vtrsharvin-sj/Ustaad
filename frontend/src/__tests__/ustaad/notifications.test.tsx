// @vitest-environment jsdom
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nextProvider } from 'react-i18next';
import { ustaadI18n } from '../../ustaad/i18n/instance';
import { NotificationHost } from '../../ustaad/design/components/NotificationHost';
import { ToastProvider, useToast } from '../../ustaad/design/components/Toast';
import { MAX_VISIBLE, notifications } from '../../ustaad/services/notifications';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLElement;

const items = () => Array.from(document.querySelectorAll<HTMLElement>('.uc-toast'));
const post = (fn: () => void) => act(() => { fn(); });

beforeEach(async () => {
  vi.useFakeTimers();
  notifications.dismissAll();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root.render(<I18nextProvider i18n={ustaadI18n}><NotificationHost /></I18nextProvider>);
  });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  notifications.dismissAll();
  vi.useRealTimers();
});

describe('notifications', () => {
  it('shows at most 3 and promotes queued ones when a visible one is dismissed', () => {
    const ids: number[] = [];
    post(() => { for (let i = 0; i < 5; i++) ids.push(notifications.notify({ title: `n${i}`, severity: 'error' })); });
    expect(MAX_VISIBLE).toBe(3);
    expect(items().map((n) => n.textContent)).toEqual(['n0', 'n1', 'n2']);
    post(() => notifications.dismiss(ids[0]));
    expect(items().map((n) => n.querySelector('.uc-toast__title')!.textContent)).toEqual(['n1', 'n2', 'n3']);
  });

  it('suppresses duplicates by key and updates the existing one', () => {
    post(() => { notifications.notify({ key: 'xp', title: '+5 XP' }); notifications.notify({ key: 'xp', title: '+10 XP' }); });
    expect(items()).toHaveLength(1);
    expect(items()[0].querySelector('.uc-toast__title')!.textContent).toBe('+10 XP');
  });

  it('restarts the timer when a duplicate updates the notification', () => {
    post(() => notifications.notify({ key: 'xp', title: 'a' }));
    act(() => { vi.advanceTimersByTime(3000); });
    post(() => notifications.notify({ key: 'xp', title: 'b' }));
    act(() => { vi.advanceTimersByTime(3000); });
    expect(items()).toHaveLength(1);
    act(() => { vi.advanceTimersByTime(1100); });
    expect(items()).toHaveLength(0);
  });

  it('auto-dismisses by severity: success/info 4s, warning 6s, error never', () => {
    post(() => {
      notifications.notify({ key: 's', title: 's', severity: 'success' });
      notifications.notify({ key: 'i', title: 'i', severity: 'info' });
      notifications.notify({ key: 'w', title: 'w', severity: 'warning' });
    });
    act(() => { vi.advanceTimersByTime(4001); });
    expect(items().map((n) => n.dataset.notificationKey)).toEqual(['w']);
    act(() => { vi.advanceTimersByTime(2000); });
    expect(items()).toHaveLength(0);
    post(() => notifications.notify({ key: 'e', title: 'e', severity: 'error' }));
    act(() => { vi.advanceTimersByTime(60000); });
    expect(items()).toHaveLength(1);
  });

  it('pauses the timer on hover and resumes on leave', () => {
    post(() => notifications.notify({ title: 'hold' }));
    const el = items()[0];
    act(() => { el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); });
    act(() => { vi.advanceTimersByTime(10000); });
    expect(items()).toHaveLength(1);
    act(() => { el.dispatchEvent(new MouseEvent('mouseout', { bubbles: true })); });
    act(() => { vi.advanceTimersByTime(4100); });
    expect(items()).toHaveLength(0);
  });

  it('dismisses with the close button', () => {
    post(() => notifications.notify({ title: 'bye', severity: 'error' }));
    const close = items()[0].querySelector('button')!;
    expect(close.getAttribute('aria-label')).toBe('Close');
    act(() => { close.click(); });
    expect(items()).toHaveLength(0);
  });

  it('uses role=alert for errors and role=status for the rest, inside a labelled region', () => {
    post(() => {
      notifications.notify({ key: 'e', title: 'e', severity: 'error' });
      notifications.notify({ key: 's', title: 's', severity: 'success' });
      notifications.notify({ key: 'w', title: 'w', severity: 'warning' });
    });
    const byKey = (k: string) => document.querySelector<HTMLElement>(`[data-notification-key="${k}"]`)!;
    expect(byKey('e').getAttribute('role')).toBe('alert');
    expect(byKey('s').getAttribute('role')).toBe('status');
    expect(byKey('w').getAttribute('role')).toBe('status');
    expect(byKey('s').closest('[aria-live="polite"]')).not.toBeNull();
    expect(document.querySelector('[role="region"]')!.getAttribute('aria-label')).toBe('Notifications');
  });

  it('keeps the useToast() API working on top of the service', () => {
    let api!: ReturnType<typeof useToast>;
    function Probe() { api = useToast(); return null; }
    act(() => { root.render(<I18nextProvider i18n={ustaadI18n}><ToastProvider><Probe /></ToastProvider></I18nextProvider>); });
    const id = api.show({ title: 'legacy', variant: 'warning' });
    act(() => { api.show({ title: 'legacy', variant: 'warning' }); });
    expect(items()).toHaveLength(1);
    act(() => api.dismiss(id));
    expect(items()).toHaveLength(0);
  });
});
