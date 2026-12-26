// Tiny event channel: the tutor panel announces a new message so the mobile tab bar can show a badge.
export const TUTOR_MESSAGE_EVENT = 'ustaad:tutor-message';

export function announceTutorMessage(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(TUTOR_MESSAGE_EVENT));
}

export function subscribeTutorMessages(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(TUTOR_MESSAGE_EVENT, cb);
  return () => window.removeEventListener(TUTOR_MESSAGE_EVENT, cb);
}
