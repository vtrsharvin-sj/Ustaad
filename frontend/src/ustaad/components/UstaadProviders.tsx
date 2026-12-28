import type { ReactNode } from 'react';
import { ToastProvider } from '../design/components/Toast';
import { UstaadI18nProvider } from '../i18n/UstaadI18nProvider';
import { useAppearance } from '../hooks/useAppearance';
import { ProgressNotifier } from './ProgressNotifier';

/**
 * Ustaad's providers: its own i18n scope (Velxio's i18n is untouched), the toast host, and the
 * notifier that turns real progress awards into toasts. Progress and preferences live in
 * module-level stores, so they need no provider.
 */
export function UstaadProviders({ children }: { children?: ReactNode }) {
  useAppearance();
  return (
    <UstaadI18nProvider>
      <ToastProvider>
        <ProgressNotifier />
        {children}
      </ToastProvider>
    </UstaadI18nProvider>
  );
}

export default UstaadProviders;
