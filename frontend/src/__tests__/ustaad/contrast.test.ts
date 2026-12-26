/**
 * WCAG 2.x contrast check for the Ustaad design tokens.
 * Validates: Requirements 4.5, 23.2
 *
 * Thresholds:
 *  - Body text pairs and coloured text tokens (primary, accent, success, xp,
 *    danger) used as text on bg/surface: >= 4.5:1.
 *  - Focus ring against bg/surface/surface-2: >= 3:1 (non-text UI component).
 *  - --u-border is decorative and not asserted.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(__dirname, '../../ustaad/design/tokens.css'), 'utf8');

function block(selector: string): Record<string, string> {
  const re = new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}', 'g');
  const out: Record<string, string> = {};
  for (const m of css.matchAll(re)) {
    for (const d of m[1].matchAll(/(--u-[\w-]+)\s*:\s*([^;]+);/g)) out[d[1]] = d[2].trim();
  }
  return out;
}

const dark = block(':root');
const light = { ...dark, ...block(":root[data-theme='light']") };

function lum(hex: string): number {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(a: string, b: string): number {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

const textPairs: [string, string][] = [
  ...['--u-text', '--u-text-muted'].flatMap((fg) =>
    ['--u-bg', '--u-surface', '--u-surface-2'].map((bg) => [fg, bg] as [string, string]),
  ),
  ['--u-on-primary', '--u-primary-fill'],
  ...['--u-danger', '--u-success', '--u-xp', '--u-accent', '--u-primary'].flatMap((fg) =>
    ['--u-bg', '--u-surface'].map((bg) => [fg, bg] as [string, string]),
  ),
];
const focusPairs: [string, string][] = ['--u-bg', '--u-surface', '--u-surface-2'].map((bg) => [
  '--u-focus',
  bg,
]);

describe.each([
  ['dark', dark],
  ['light', light],
] as const)('contrast (%s theme)', (_name, theme) => {
  it.each(textPairs)('%s on %s >= 4.5:1', (fg, bg) => {
    expect(theme[fg], fg).toMatch(/^#[0-9a-f]{6}$/i);
    expect(theme[bg], bg).toMatch(/^#[0-9a-f]{6}$/i);
    expect(ratio(theme[fg], theme[bg])).toBeGreaterThanOrEqual(4.5);
  });

  it.each(focusPairs)('%s on %s >= 3:1', (fg, bg) => {
    expect(ratio(theme[fg], theme[bg])).toBeGreaterThanOrEqual(3);
  });
});
