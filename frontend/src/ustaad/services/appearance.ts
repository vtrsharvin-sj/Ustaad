// Accessibility and appearance preferences that act on the whole document.
// They are written as attributes on <html>, and CSS (motion.css, base.css) reacts to them.
import type { Prefs } from './storage/prefs';

export type AppearancePrefs = Pick<Prefs, 'reduceMotion' | 'textScale' | 'highContrastFocus'>;

let modalityInstalled = false;
/**
 * Writes the last input kind to <html data-u-input="keyboard|pointer">. Parts on the canvas (Wokwi custom
 * elements) take focus inside their shadow DOM, where :focus-visible does not reach the host, so the CSS
 * focus ring for them uses this attribute instead. Installed once.
 */
export function installInputModality(root: HTMLElement = document.documentElement): void {
  if (modalityInstalled || typeof window === 'undefined') return;
  modalityInstalled = true;
  const set = (v: 'keyboard' | 'pointer') => {
    if (root.dataset.uInput !== v) root.dataset.uInput = v;
  };
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' || e.key.startsWith('Arrow') || e.key === 'Enter' || e.key === ' ') set('keyboard');
  }, true);
  window.addEventListener('pointerdown', () => set('pointer'), true);
}

export function applyAppearance(p: AppearancePrefs, root: HTMLElement = document.documentElement): void {
  root.dataset.uMotion = p.reduceMotion;
  root.dataset.uFocus = p.highContrastFocus ? 'high' : 'normal';
  root.dataset.uText = String(p.textScale);
  root.style.setProperty('--u-text-scale', String(p.textScale / 100));
}
