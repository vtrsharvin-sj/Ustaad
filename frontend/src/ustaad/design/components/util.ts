import './components.css';

/** Join class names, skipping falsy values. */
export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Index after an arrow/Home/End key press in a roving group, or null if the key is not handled. */
export function rovingIndex(key: string, current: number, count: number, vertical = false): number | null {
  if (count === 0) return null;
  if (key === 'ArrowRight' || (vertical && key === 'ArrowDown')) return (current + 1) % count;
  if (key === 'ArrowLeft' || (vertical && key === 'ArrowUp')) return (current - 1 + count) % count;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return null;
}
