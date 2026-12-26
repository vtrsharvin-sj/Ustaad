// Teacher mode state: a view-only override. It never touches the progress document; the
// progression code treats every level as unlocked while it is on. The flag lives in
// sessionStorage and is ignored whenever the access policy denies it.
import { useSyncExternalStore } from 'react';
import { getAccessPolicy, type AccessPolicy } from './accessPolicy';

export const TEACHER_SESSION_KEY = 'ustaad-teacher-session';

export interface TeacherModeStore {
  isTeacherMode(): boolean;
  /** Returns the resulting state. Refused (stays off) when the policy denies. */
  setTeacherMode(on: boolean): boolean;
  subscribe(listener: () => void): () => void;
}

export function createTeacherModeStore(
  policy: AccessPolicy,
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null,
): TeacherModeStore {
  const listeners = new Set<() => void>();
  let on = false;
  try {
    on = policy.canUseTeacherMode() && storage?.getItem(TEACHER_SESSION_KEY) === '1';
  } catch {
    on = false;
  }
  return {
    isTeacherMode: () => on && policy.canUseTeacherMode(),
    setTeacherMode(next) {
      if (!policy.canUseTeacherMode()) return false;
      if (next === on) return on;
      on = next;
      try {
        if (on) storage?.setItem(TEACHER_SESSION_KEY, '1');
        else storage?.removeItem(TEACHER_SESSION_KEY);
      } catch {
        /* session storage unavailable: keep in-memory state */
      }
      listeners.forEach((l) => l());
      return on;
    },
    subscribe(l) {
      listeners.add(l);
      return () => { listeners.delete(l); };
    },
  };
}

function sessionStore(): Storage | null {
  try { return typeof sessionStorage === 'undefined' ? null : sessionStorage; } catch { return null; }
}

let shared: TeacherModeStore | null = null;
function store(): TeacherModeStore {
  return (shared ??= createTeacherModeStore(getAccessPolicy(), sessionStore()));
}

export const isTeacherMode = (): boolean => store().isTeacherMode();
export const setTeacherMode = (on: boolean): boolean => store().setTeacherMode(on);
export const canUseTeacherMode = (): boolean => getAccessPolicy().canUseTeacherMode();

/** [on, set, allowed] */
export function useTeacherMode(): [boolean, (on: boolean) => void, boolean] {
  const s = store();
  const on = useSyncExternalStore(s.subscribe, s.isTeacherMode, () => false);
  return [on, setTeacherMode, canUseTeacherMode()];
}
