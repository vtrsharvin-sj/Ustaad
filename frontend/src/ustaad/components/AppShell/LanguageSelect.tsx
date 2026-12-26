import { Globe } from 'lucide-react';
import { setUstaadLanguage, type UstaadLng } from '../../i18n/instance';
import { useUstaadT } from '../../i18n/useUstaadT';
import type { PrefLang } from '../../services/storage/prefs';
import { PopoverMenu } from './PopoverMenu';

const LANGS: { lng: UstaadLng; pref: PrefLang; short: string }[] = [
  { lng: 'en', pref: 'en-IN', short: 'EN' },
  { lng: 'hi', pref: 'hi-IN', short: 'हि' },
  { lng: 'ta', pref: 'ta-IN', short: 'த' },
];

/** Language menu: EN, Hindi and Tamil by native name. Applies instantly, no reload. */
export function LanguageSelect() {
  const { t, lng } = useUstaadT();
  const current = LANGS.find((l) => l.lng === lng) ?? LANGS[0];
  const nativeName = t(`language.${current.lng}`);
  return (
    <PopoverMenu
      label={`${t('language.label')}: ${nativeName}`}
      triggerClassName="u-chip"
      kind="radio"
      items={LANGS.map((l) => ({
        id: l.lng,
        label: t(`language.${l.lng}`),
        checked: l.lng === current.lng,
        onSelect: () => void setUstaadLanguage(l.pref),
      }))}
      trigger={
        <>
          <Globe size={16} aria-hidden="true" />
          <span className="u-chip__text u-chip__text--full">{nativeName}</span>
          <span className="u-chip__text u-chip__text--short" aria-hidden="true">{current.short}</span>
        </>
      }
    />
  );
}
