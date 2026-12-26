import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useUstaadT } from '../../i18n/useUstaadT';
import { IconButton } from './IconButton';
import { cx } from './util';

export type ToastVariant = 'success' | 'warning' | 'error' | 'info';

export interface ToastOptions {
  title: string;
  description?: string;
  variant?: ToastVariant;
  /** ms until auto-dismiss. 0 keeps it until dismissed. Defaults: 5000, errors 8000. */
  duration?: number;
}

interface ToastEntry extends ToastOptions { id: number; variant: ToastVariant }

interface ToastApi {
  show: (options: ToastOptions) => number;
  dismiss: (id: number) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}

const ICONS: Record<ToastVariant, React.ReactNode> = {
  success: <CheckCircle2 size={18} />,
  warning: <AlertTriangle size={18} />,
  error: <XCircle size={18} />,
  info: <Info size={18} />,
};

const ToastItem: React.FC<{ toast: ToastEntry; onDismiss: (id: number) => void }> = ({ toast, onDismiss }) => {
  const { t } = useUstaadT();
  const [paused, setPaused] = useState(false);
  const duration = toast.duration ?? (toast.variant === 'error' ? 8000 : 5000);

  useEffect(() => {
    if (duration <= 0 || paused) return;
    const id = setTimeout(() => onDismiss(toast.id), duration);
    return () => clearTimeout(id);
  }, [duration, paused, toast.id, onDismiss]);

  return (
    <div
      className={cx('uc uc-toast', `uc-toast--${toast.variant}`)}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <span className="uc-toast__icon" aria-hidden="true">{ICONS[toast.variant]}</span>
      <div className="uc-toast__text">
        <div className="uc-toast__title">{toast.title}</div>
        {toast.description && <div className="uc-toast__desc">{toast.description}</div>}
      </div>
      <IconButton label={t('common.close')} icon={<X size={16} />} onClick={() => onDismiss(toast.id)} noTooltip />
    </div>
  );
};

/** Provides `useToast()` and renders the polite live region that announces toasts. */
export const ToastProvider: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const { t } = useUstaadT();
  const [toasts, setToasts] = useState<ToastEntry[]>([]);
  const counter = useRef(0);

  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((x) => x.id !== id)), []);
  const show = useCallback((options: ToastOptions) => {
    const id = ++counter.current;
    setToasts((list) => [...list.slice(-3), { ...options, id, variant: options.variant ?? 'success' }]);
    return id;
  }, []);
  const api = useMemo(() => ({ show, dismiss }), [show, dismiss]);

  const region = (
    // The region is always mounted, so assistive tech registers it before the first toast arrives.
    <div className="uc uc-toasts" role="region" aria-label={t('common.notifications')}>
      <div aria-live="polite" aria-atomic="false" role="log" style={{ display: 'contents' }}>
        {toasts.map((x) => <ToastItem key={x.id} toast={x} onDismiss={dismiss} />)}
      </div>
    </div>
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      {typeof document !== 'undefined' ? createPortal(region, document.body) : null}
    </ToastContext.Provider>
  );
};
