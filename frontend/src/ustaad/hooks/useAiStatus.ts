import { useEffect, useSyncExternalStore } from 'react';
import { ensureAiStatus, getAiStatus, recheckAiStatus, subscribeAiStatus, type AiStatus } from '../services/aiStatus';

/** The shared AI status. The first user triggers the one-time /health check. */
export function useAiStatus(): { status: AiStatus; blocked: boolean; recheck: () => Promise<void> } {
  const status = useSyncExternalStore(subscribeAiStatus, getAiStatus, getAiStatus);
  useEffect(() => { ensureAiStatus(); }, []);
  return { status, blocked: status.state === 'unavailable' || status.state === 'offline', recheck: recheckAiStatus };
}
