import { useTranslation } from 'react-i18next';
import { ustaadI18n } from './instance';

/** Translation hook bound to Ustaad's instance (works with or without the provider). */
export function useUstaadT() {
  const { t, i18n } = useTranslation(undefined, { i18n: ustaadI18n });
  return { t, lng: i18n.language };
}
