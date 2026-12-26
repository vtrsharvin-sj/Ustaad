import type { ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { i18n as velxioI18n } from '../../i18n';

/**
 * Puts Velxio's own i18n instance back in scope. UstaadProviders installs Ustaad's instance as the
 * default for react-i18next, so Velxio components that call `useTranslation()` (EditorPage and everything
 * under it) would otherwise look their keys up in Ustaad's resources and show raw keys.
 * Ustaad components bind their own instance explicitly (useUstaadT), so they are unaffected.
 */
export function VelxioI18nScope({ children }: { children?: ReactNode }) {
  return <I18nextProvider i18n={velxioI18n}>{children}</I18nextProvider>;
}
