import { useEffect, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { applyDocumentLang, ustaadI18n, type UstaadLng } from './instance';

/** Scopes Ustaad's i18n instance to its subtree and keeps <html lang> in sync (Ustaad wins here). */
export function UstaadI18nProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    applyDocumentLang();
    const onChange = (lng: string) => applyDocumentLang(lng as UstaadLng);
    ustaadI18n.on('languageChanged', onChange);
    // Velxio's LocaleSync writes <html lang> asynchronously (after loading its locale bundle), so it
    // can land after the mount effect above. Re-apply whenever something else changes the attribute.
    let observer: MutationObserver | undefined;
    if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined') {
      observer = new MutationObserver(() => {
        if (document.documentElement.lang !== ustaadI18n.language) applyDocumentLang();
      });
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    }
    return () => {
      ustaadI18n.off('languageChanged', onChange);
      observer?.disconnect();
    };
  }, []);
  return <I18nextProvider i18n={ustaadI18n}>{children}</I18nextProvider>;
}
