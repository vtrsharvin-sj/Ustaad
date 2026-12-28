import { useEffect, useState } from 'react';
import { usePrefs } from './usePrefs';

const QUERY = '(prefers-reduced-motion: reduce)';

function read(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(QUERY).matches;
}

/**
 * True when motion should be reduced: the learner chose "Always reduce" in Settings, or the
 * operating system asks for it. Safe in SSR and jsdom.
 */
export function useReducedMotion(): boolean {
  const [system, setSystem] = useState<boolean>(read);
  const [prefs] = usePrefs();

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia(QUERY);
    const onChange = (e: MediaQueryListEvent) => setSystem(e.matches);
    setSystem(mql.matches);
    if (mql.addEventListener) {
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    }
    mql.addListener?.(onChange);
    return () => mql.removeListener?.(onChange);
  }, []);

  return prefs.reduceMotion === 'reduce' || system;
}
