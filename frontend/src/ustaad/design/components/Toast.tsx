import React from 'react';
import { notifications, type NotificationSeverity } from '../../services/notifications';
import { NotificationHost } from './NotificationHost';

// `useToast()` keeps its original shape, but toasts now go through the central notification service
// (src/ustaad/services/notifications.ts), so they work from any subtree and share one host.

export type ToastVariant = NotificationSeverity;

export interface ToastOptions {
  title: string;
  description?: string;
  variant?: ToastVariant;
  /** ms until auto-dismiss. 0 keeps it until dismissed. Defaults depend on the variant. */
  duration?: number;
  /** Toasts with the same key replace each other instead of stacking. */
  key?: string;
}

interface ToastApi {
  show: (options: ToastOptions) => number;
  dismiss: (id: number) => void;
}

const api: ToastApi = {
  show: ({ variant, ...rest }) => notifications.notify({ ...rest, severity: variant }),
  dismiss: (id) => notifications.dismiss(id),
};

export function useToast(): ToastApi {
  return api;
}

/** Mounts the notification host. Kept as a provider so existing call sites do not change. */
export const ToastProvider: React.FC<{ children?: React.ReactNode }> = ({ children }) => (
  <>
    {children}
    <NotificationHost />
  </>
);
