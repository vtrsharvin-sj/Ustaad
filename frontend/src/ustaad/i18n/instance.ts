/**
 * Ustaad's own i18next instance (design decision D3).
 *
 * It is completely separate from Velxio's instance in `src/i18n`, which is tied to URL locale
 * routing. Ustaad's language lives in the preferences store (`lang`: en-IN | hi-IN | ta-IN).
 *
 * <html lang> behaviour: Velxio's `LocaleSync` also writes `document.documentElement.lang`
 * whenever its URL locale changes. To resolve that conflict, `UstaadI18nProvider` re-applies
 * Ustaad's language on mount and on every language change, so Ustaad's language wins while an
 * Ustaad screen is mounted. Velxio's own pages (/editor, /examples) are outside the provider and
 * keep Velxio's value.
 */
import i18next, { type i18n } from 'i18next';
import en from './en.json';
import hi from './hi.json';
import ta from './ta.json';
import experiments from './experiments.json';
import { loadPrefs, updatePrefs, type PrefLang } from '../services/storage/prefs';

export type UstaadLng = 'en' | 'hi' | 'ta';

export const LANG_TO_LNG: Record<PrefLang, UstaadLng> = { 'en-IN': 'en', 'hi-IN': 'hi', 'ta-IN': 'ta' };

export function toLng(lang: string | undefined | null): UstaadLng {
  return (lang && (LANG_TO_LNG as Record<string, UstaadLng>)[lang]) || 'en';
}

export const ustaadI18n: i18n = i18next.createInstance();

void ustaadI18n.init({
  resources: {
    en: { translation: { ...en, conceptLab: { ...en.conceptLab, experiment: experiments.en } } },
    hi: { translation: { ...hi, conceptLab: { ...hi.conceptLab, experiment: experiments.hi } } },
    ta: { translation: { ...ta, conceptLab: { ...ta.conceptLab, experiment: experiments.ta } } },
  },
  lng: toLng(loadPrefs().lang),
  fallbackLng: 'en',
  supportedLngs: ['en', 'hi', 'ta'],
  interpolation: { escapeValue: false },
  returnNull: false,
  initImmediate: false, // resources are bundled: initialise synchronously
});

/** Set <html lang> to the active Ustaad language. */
export function applyDocumentLang(lng: UstaadLng = ustaadI18n.language as UstaadLng): void {
  if (typeof document !== 'undefined') document.documentElement.lang = lng;
}

/** Change language, persist it in prefs and update <html lang>. */
export async function setUstaadLanguage(lang: PrefLang): Promise<void> {
  const lng = toLng(lang);
  await ustaadI18n.changeLanguage(lng);
  updatePrefs({ lang });
  applyDocumentLang(lng);
}
