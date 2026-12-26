// Layout state for Ustaad workspaces (EditorPage workspaceMode 'beginner' | 'advanced').
// Velxio's own mode ('velxio') ignores this store. Values persist in prefs.panelSizes.
import { create } from 'zustand';
import type { MobileTab } from '../core/layout';
import { loadPrefs, updatePrefs } from '../services/storage/prefs';

export const EDITOR_WIDTH_MIN = 20;
export const EDITOR_WIDTH_MAX = 80;
export const TUTOR_WIDTH_MIN = 280;
export const TUTOR_WIDTH_MAX = 640;
export const EDITOR_WIDTH_DEFAULT = 45;
export const TUTOR_WIDTH_DEFAULT = 380;

const FOCUS_KEY = 'ustaad-focus-mode';
function readFocus(): boolean {
  try {
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(FOCUS_KEY) === '1';
  } catch {
    return false;
  }
}
function writeFocus(v: boolean): void {
  try {
    if (v) sessionStorage.setItem(FOCUS_KEY, '1');
    else sessionStorage.removeItem(FOCUS_KEY);
  } catch {
    /* storage unavailable: focus mode lasts until reload */
  }
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

export interface UstaadLayoutState {
  editorCollapsed: boolean;
  explorerCollapsed: boolean;
  consoleOpen: boolean;
  editorWidthPct: number;
  tutorWidthPx: number;
  /** True once the learner resized or collapsed a panel in the current topic. Never persisted. */
  userOverride: boolean;
  /** Current Ustaad workspace mode (mirrors the preference; set by useWorkspaceMode). Never written to Velxio's stores. */
  workspaceMode: 'beginner' | 'advanced';
  setWorkspaceMode: (m: 'beginner' | 'advanced') => void;
  /** Focus mode: hides the explorer, the console and the second header line. Kept for the browser session. */
  focusMode: boolean;
  setFocusMode: (v: boolean) => void;
  /** Active tab below 768px (Canvas, Code, Tutor, Console). Never persisted. */
  mobileTab: MobileTab;
  setMobileTab: (t: MobileTab) => void;
  /** Apply step-driven defaults in memory only (not persisted, not an override). */
  applyDefaults: (d: Partial<Pick<Persisted, 'editorCollapsed' | 'consoleOpen' | 'editorWidthPct' | 'tutorWidthPx'>>) => void;
  /** Forget the override (call when the topic changes). */
  resetOverride: () => void;
  setEditorCollapsed: (v: boolean) => void;
  setExplorerCollapsed: (v: boolean) => void;
  setConsoleOpen: (v: boolean) => void;
  setEditorWidthPct: (v: number) => void;
  setTutorWidthPx: (v: number) => void;
}

export type Persisted = Pick<
  UstaadLayoutState,
  'editorCollapsed' | 'explorerCollapsed' | 'consoleOpen' | 'editorWidthPct' | 'tutorWidthPx'
>;

function readPersisted(): Persisted {
  const s = loadPrefs().panelSizes;
  const num = (k: string, d: number, lo: number, hi: number) =>
    typeof s[k] === 'number' ? clamp(s[k], lo, hi) : d;
  return {
    editorCollapsed: s.editorCollapsed === 1,
    explorerCollapsed: s.explorerCollapsed === 1,
    consoleOpen: s.consoleOpen === 1,
    editorWidthPct: num('editorWidthPct', EDITOR_WIDTH_DEFAULT, EDITOR_WIDTH_MIN, EDITOR_WIDTH_MAX),
    tutorWidthPx: num('tutorWidthPx', TUTOR_WIDTH_DEFAULT, TUTOR_WIDTH_MIN, TUTOR_WIDTH_MAX),
  };
}

function persist(patch: Record<string, number>): void {
  const cur = loadPrefs().panelSizes;
  updatePrefs({ panelSizes: { ...cur, ...patch } });
}

export const useUstaadLayoutStore = create<UstaadLayoutState>((set) => ({
  ...readPersisted(),
  userOverride: false,
  workspaceMode: 'beginner',
  focusMode: readFocus(),
  setFocusMode: (v) => {
    set({ focusMode: v });
    writeFocus(v);
  },
  mobileTab: 'canvas',
  setMobileTab: (t) => set((s) => (s.mobileTab === t ? s : { mobileTab: t })),
  setWorkspaceMode: (m) => set((s) => (s.workspaceMode === m ? s : { workspaceMode: m })),
  applyDefaults: (d) => set(d),
  resetOverride: () => set({ userOverride: false }),
  setEditorCollapsed: (v) => {
    set({ editorCollapsed: v, userOverride: true });
    persist({ editorCollapsed: v ? 1 : 0 });
  },
  setExplorerCollapsed: (v) => {
    set({ explorerCollapsed: v, userOverride: true });
    persist({ explorerCollapsed: v ? 1 : 0 });
  },
  setConsoleOpen: (v) => {
    set({ consoleOpen: v, userOverride: true });
    persist({ consoleOpen: v ? 1 : 0 });
  },
  setEditorWidthPct: (v) => {
    const n = clamp(v, EDITOR_WIDTH_MIN, EDITOR_WIDTH_MAX);
    set({ editorWidthPct: n, userOverride: true });
    persist({ editorWidthPct: n });
  },
  setTutorWidthPx: (v) => {
    const n = clamp(v, TUTOR_WIDTH_MIN, TUTOR_WIDTH_MAX);
    set({ tutorWidthPx: n, userOverride: true });
    persist({ tutorWidthPx: n });
  },
}));
