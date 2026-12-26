import { useSyncExternalStore } from 'react';

/** Reactive `matchMedia`. Returns false where matchMedia is unavailable (jsdom, SSR). */
export function useMediaQuery(query: string): boolean {
  const subscribe = (cb: () => void): (() => void) => {
    if (typeof window === 'undefined' || !window.matchMedia) return () => {};
    const mq = window.matchMedia(query);
    mq.addEventListener('change', cb);
    return () => mq.removeEventListener('change', cb);
  };
  const get = (): boolean =>
    typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(query).matches;
  return useSyncExternalStore(subscribe, get, () => false);
}
