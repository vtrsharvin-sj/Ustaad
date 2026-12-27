import { useMemo, useSyncExternalStore } from 'react';
import { narration as defaultNarration, type Narration, type NarrationSnapshot } from '../services/narration';

export interface UseNarration extends NarrationSnapshot {
  play: Narration['play'];
  pause: Narration['pause'];
  resume: Narration['resume'];
  stop: Narration['stop'];
  replay: Narration['replay'];
  retry: Narration['retry'];
  setMuted: Narration['setMuted'];
  setSpeed: Narration['setSpeed'];
  playBrowser: Narration['playBrowser'];
  setProvider: Narration['setProvider'];
}

/** React binding for the narration service (the app-wide singleton unless one is passed in). */
export function useNarration(service: Narration = defaultNarration): UseNarration {
  const snap = useSyncExternalStore(service.subscribe, service.getSnapshot, service.getSnapshot);
  const actions = useMemo(
    () => ({
      play: service.play,
      pause: service.pause,
      resume: service.resume,
      stop: service.stop,
      replay: service.replay,
      retry: service.retry,
      setMuted: service.setMuted,
      setSpeed: service.setSpeed,
      playBrowser: service.playBrowser,
      setProvider: service.setProvider,
    }),
    [service],
  );
  return { ...snap, ...actions };
}
