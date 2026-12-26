/* Ustaad Monaco themes, font and key-line decorations (task 7.10).
 *
 * Monaco paints into its own DOM and cannot read CSS custom properties, so the colours below restate
 * the --u-* tokens (design/tokens.css) as literals. A test keeps them in step with tokens.css.
 * Used only when EditorPage runs in a non-Velxio workspace mode; /editor keeps the velxio-* themes.
 */
import type { Monaco } from '@monaco-editor/react';
import type { editor as MonacoEditor } from 'monaco-editor';

export const USTAAD_MONACO_DARK = 'ustaad-dark';
export const USTAAD_MONACO_LIGHT = 'ustaad-light';

/** Token literals per theme. Keys mirror the --u-* names in tokens.css. */
export const USTAAD_MONACO_TOKENS = {
  dark: {
    bg: '#0b1020',
    surface: '#121a2e',
    surface2: '#18223a',
    border: '#25314d',
    text: '#e8edf7',
    textMuted: '#a3b0c8',
    primary: '#3b82f6',
    accent: '#22d3ee',
    success: '#10b981',
    xp: '#f59e0b',
    danger: '#f05252',
  },
  light: {
    bg: '#f7f9fc',
    surface: '#ffffff',
    surface2: '#eef2f8',
    border: '#d5dce8',
    text: '#0e1525',
    textMuted: '#4a5873',
    primary: '#1d5fd6',
    accent: '#0e7490',
    success: '#047857',
    xp: '#b45309',
    danger: '#c81e1e',
  },
} as const;

type Palette = (typeof USTAAD_MONACO_TOKENS)['dark'] | (typeof USTAAD_MONACO_TOKENS)['light'];

const hex = (c: string) => c.replace('#', '');

function themeData(p: Palette, base: 'vs' | 'vs-dark'): MonacoEditor.IStandaloneThemeData {
  return {
    base,
    inherit: true,
    rules: [
      { token: '', foreground: hex(p.text) },
      { token: 'comment', foreground: hex(p.textMuted), fontStyle: 'italic' },
      { token: 'keyword', foreground: hex(p.primary) },
      { token: 'string', foreground: hex(p.success) },
      { token: 'number', foreground: hex(p.xp) },
      { token: 'type', foreground: hex(p.accent) },
      { token: 'delimiter', foreground: hex(p.textMuted) },
      { token: 'predefined', foreground: hex(p.accent) },
    ],
    colors: {
      'editor.background': p.bg,
      'editor.foreground': p.text,
      'editorGutter.background': p.bg,
      'editorLineNumber.foreground': p.textMuted,
      'editorLineNumber.activeForeground': p.text,
      'editorIndentGuide.background1': p.border,
      'editor.lineHighlightBackground': p.surface,
      'editor.lineHighlightBorder': p.surface,
      'editor.selectionBackground': p.primary + '55',
      'editorCursor.foreground': p.accent,
      'editorError.foreground': p.danger,
      'editorWidget.background': p.surface2,
      'editorWidget.border': p.border,
      'editorSuggestWidget.background': p.surface2,
      'editorSuggestWidget.border': p.border,
      'editorHoverWidget.background': p.surface2,
      'editorHoverWidget.border': p.border,
      'input.background': p.surface,
      'dropdown.background': p.surface2,
      'minimap.background': p.bg,
      'scrollbar.shadow': p.bg,
    },
  };
}

/** Register both Ustaad themes on a monaco instance. Idempotent per instance. */
export function defineUstaadThemes(monaco: Monaco): void {
  const g = monaco as unknown as { __ustaadThemes?: boolean };
  if (g.__ustaadThemes) return;
  g.__ustaadThemes = true;
  monaco.editor.defineTheme(USTAAD_MONACO_DARK, themeData(USTAAD_MONACO_TOKENS.dark, 'vs-dark'));
  monaco.editor.defineTheme(USTAAD_MONACO_LIGHT, themeData(USTAAD_MONACO_TOKENS.light, 'vs'));
}

export function ustaadMonacoThemeFor(resolved: 'dark' | 'light'): string {
  return resolved === 'light' ? USTAAD_MONACO_LIGHT : USTAAD_MONACO_DARK;
}

/** JetBrains Mono (self-hosted as 'Ustaad Mono') 13/20, per the type scale. */
export const USTAAD_EDITOR_OPTIONS = {
  fontFamily: "'Ustaad Mono', ui-monospace, 'SFMono-Regular', Consolas, 'Liberation Mono', monospace",
  fontSize: 13,
  lineHeight: 20,
  fontLigatures: false,
} as const;

/** Monaco measures glyphs once; re-measure after the self-hosted font has loaded. */
export function remeasureWhenFontReady(monaco: Monaco): void {
  if (typeof document === 'undefined' || !document.fonts) return;
  const done = () => monaco.editor.remeasureFonts();
  Promise.all([document.fonts.load('13px "Ustaad Mono"'), document.fonts.ready]).then(done, done);
}

const KEY_LINE_CLASS = 'u-key-line';

/** Replace the key-line decorations; pass an empty list to clear. Returns the new decoration ids. */
export function applyKeyLineDecorations(
  ed: MonacoEditor.IStandaloneCodeEditor,
  previous: string[],
  lines: number[],
): string[] {
  return ed.deltaDecorations(
    previous,
    lines.map((n) => ({
      range: { startLineNumber: n, startColumn: 1, endLineNumber: n, endColumn: 1 },
      options: {
        isWholeLine: true,
        className: KEY_LINE_CLASS,
        linesDecorationsClassName: 'u-key-line-gutter',
      },
    })),
  );
}
