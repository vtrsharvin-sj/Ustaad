import { useLayoutEffect } from 'react';
import { applyAppearance, installInputModality } from '../services/appearance';
import { usePrefs } from './usePrefs';

/** Keeps <html> attributes in step with the saved motion, text size and focus preferences. */
export function useAppearance(): void {
  const [prefs] = usePrefs();
  const { reduceMotion, textScale, highContrastFocus } = prefs;
  useLayoutEffect(() => {
    installInputModality();
    applyAppearance({ reduceMotion, textScale, highContrastFocus });
  }, [reduceMotion, textScale, highContrastFocus]);
}
