// Which required connection the learner picked in the wiring checklist (task 9.9). The wiring overlay rings the
// pins of that connection while it is set, in any difficulty. It clears itself, and when the step changes.
export interface ConnectionFocus {
  lessonId: string;
  step: number;
  connectionId: string;
}
let current: ConnectionFocus | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();
export const FOCUS_MS = 8000;
export const getConnectionFocus = (): ConnectionFocus | null => current;
export function setConnectionFocus(value: ConnectionFocus | null): void {
  if (timer) clearTimeout(timer);
  timer = null;
  if (current === value) return;
  current = value;
  if (value) timer = setTimeout(() => setConnectionFocus(null), FOCUS_MS);
  for (const l of [...listeners]) l();
}
export function subscribeConnectionFocus(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}
