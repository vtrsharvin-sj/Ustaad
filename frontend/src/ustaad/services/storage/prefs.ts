// Preferences are isolated per account; the original key remains the guest key.
import { storageOwner } from './db';

export const PREFS_KEY = 'ustaad-prefs-v1';
export const prefsKey = () => storageOwner() ? `${PREFS_KEY}:${storageOwner()}` : PREFS_KEY;

export type PrefLang = 'en-IN' | 'hi-IN' | 'ta-IN';
/** 'auto' = Sarvam first, and the browser voice is offered (never forced) when Sarvam is unavailable. */
export type NarrationProviderPref = 'auto' | 'sarvam' | 'browser';
export type WiringDifficulty = 'guided' | 'practice' | 'challenge';
/** 'system' follows the operating system; 'reduce' always reduces motion. (Ustaad cannot force motion on against an OS request.) */
export type MotionPref = 'system' | 'reduce';
export type TextScale = 100 | 115 | 130;
export const EDITOR_FONT_MIN = 12;
export const EDITOR_FONT_MAX = 20;
export const EDITOR_FONT_DEFAULT = 13;

export interface Prefs {
  lang: PrefLang;
  theme: 'dark' | 'light';
  narration: { auto: boolean; speed: number; provider: NarrationProviderPref };
  wiringDifficulty: WiringDifficulty;
  /** Mode for topics (lessons). */
  workspaceMode: 'beginner' | 'advanced';
  /** Mode for personal projects (defaults to Advanced until the learner chooses). */
  projectWorkspaceMode: 'beginner' | 'advanced';
  panelSizes: Record<string, number>;
  lastLesson: { id: string; step: number } | null;
  lastProjectId: string | null;
  /** Code editor font size in lesson workspaces (px, 12 to 20). */
  editorFontSize: number;
  reduceMotion: MotionPref;
  textScale: TextScale;
  /** Thicker two-colour focus ring. */
  highContrastFocus: boolean;
}

export const DEFAULT_PREFS: Prefs = {
  lang: 'en-IN',
  theme: 'dark',
  narration: { auto: false, speed: 1, provider: 'auto' },
  wiringDifficulty: 'guided',
  workspaceMode: 'beginner',
  projectWorkspaceMode: 'advanced',
  panelSizes: {},
  lastLesson: null,
  lastProjectId: null,
  editorFontSize: EDITOR_FONT_DEFAULT,
  reduceMotion: 'system',
  textScale: 100,
  highContrastFocus: false,
};

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], d: T): T =>
  typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : d;

/** Merge unknown input over the defaults, dropping any invalid field. Never throws. */
export function sanitizePrefs(raw: unknown): Prefs {
  const d = DEFAULT_PREFS;
  if (!isObj(raw)) return structuredClone(d);
  const n = isObj(raw.narration) ? raw.narration : {};
  const speed = typeof n.speed === 'number' && Number.isFinite(n.speed) && n.speed > 0 && n.speed <= 3 ? n.speed : d.narration.speed;
  const panelSizes: Record<string, number> = {};
  if (isObj(raw.panelSizes)) {
    for (const [k, v] of Object.entries(raw.panelSizes)) {
      if (typeof v === 'number' && Number.isFinite(v)) panelSizes[k] = v;
    }
  }
  const ll = raw.lastLesson;
  const lastLesson =
    isObj(ll) && typeof ll.id === 'string' && ll.id && typeof ll.step === 'number' && Number.isInteger(ll.step) && ll.step >= 0
      ? { id: ll.id, step: ll.step }
      : null;
  return {
    lang: oneOf(raw.lang, ['en-IN', 'hi-IN', 'ta-IN'] as const, d.lang),
    theme: oneOf(raw.theme, ['dark', 'light'] as const, d.theme),
    narration: {
      auto: typeof n.auto === 'boolean' ? n.auto : d.narration.auto,
      speed,
      provider: oneOf(n.provider, ['auto', 'sarvam', 'browser'] as const, d.narration.provider),
    },
    wiringDifficulty: oneOf(raw.wiringDifficulty, ['guided', 'practice', 'challenge'] as const, d.wiringDifficulty),
    workspaceMode: oneOf(raw.workspaceMode, ['beginner', 'advanced'] as const, d.workspaceMode),
    projectWorkspaceMode: oneOf(raw.projectWorkspaceMode, ['beginner', 'advanced'] as const, d.projectWorkspaceMode),
    panelSizes,
    lastLesson,
    lastProjectId: typeof raw.lastProjectId === 'string' && raw.lastProjectId ? raw.lastProjectId : null,
    editorFontSize:
      typeof raw.editorFontSize === 'number' && Number.isInteger(raw.editorFontSize) && raw.editorFontSize >= EDITOR_FONT_MIN && raw.editorFontSize <= EDITOR_FONT_MAX
        ? raw.editorFontSize
        : d.editorFontSize,
    reduceMotion: oneOf(raw.reduceMotion, ['system', 'reduce'] as const, d.reduceMotion),
    textScale: raw.textScale === 115 || raw.textScale === 130 ? raw.textScale : 100,
    highContrastFocus: typeof raw.highContrastFocus === 'boolean' ? raw.highContrastFocus : d.highContrastFocus,
  };
}

export function loadPrefs(): Prefs {
  try {
    const s = localStorage.getItem(prefsKey());
    return sanitizePrefs(s ? JSON.parse(s) : null);
  } catch {
    return structuredClone(DEFAULT_PREFS);
  }
}

/** Synchronous write (lastLesson must be persisted before a lesson loads). Returns false on failure. */
export function savePrefs(prefs: Prefs): boolean {
  try {
    localStorage.setItem(prefsKey(), JSON.stringify(sanitizePrefs(prefs)));
    notifyPrefs();
    return true;
  } catch {
    return false;
  }
}

/** Read-modify-write a partial update. */
export function updatePrefs(patch: Partial<Prefs>): Prefs {
  const next = sanitizePrefs({ ...loadPrefs(), ...patch });
  savePrefs(next);
  return next;
}

// ---- Reactive access (used by usePrefs) ----

const prefsListeners = new Set<() => void>();
function notifyPrefs(): void {
  prefsListeners.forEach((l) => l());
}

let cached: { raw: string | null; prefs: Prefs } | null = null;

/** Stable snapshot: the same object is returned until the stored value changes. */
export function getPrefsSnapshot(): Prefs {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(prefsKey());
  } catch {
    /* unavailable: defaults */
  }
  if (cached && cached.raw === raw) return cached.prefs;
  cached = { raw, prefs: loadPrefs() };
  return cached.prefs;
}

/** Notified after savePrefs and when another tab changes the stored value. */
export function subscribePrefs(fn: () => void): () => void {
  prefsListeners.add(fn);
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === prefsKey()) fn();
  };
  if (typeof window !== 'undefined') window.addEventListener('storage', onStorage);
  return () => {
    prefsListeners.delete(fn);
    if (typeof window !== 'undefined') window.removeEventListener('storage', onStorage);
  };
}
