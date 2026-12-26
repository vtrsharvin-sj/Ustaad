import { useEffect, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { applyDocumentLang, ustaadI18n, type UstaadLng } from './instance';

/** Scopes Ustaad's i18n instance to its subtree and keeps <html lang> in sync (Ustaad wins here). */
export function UstaadI18nProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    applyDocumentLang();
    const onChange = (lng: string) => applyDocumentLang(lng as UstaadLng);
    ustaadI18n.on('languageChanged', onChange);
    return () => {
      ustaadI18n.off('languageChanged', onChange);
    };
  }, []);
  return <I18nextProvider i18n={ustaadI18n}>{children}</I18nextProvider>;
}
