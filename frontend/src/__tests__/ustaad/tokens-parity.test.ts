import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(resolve(__dirname, '../../ustaad/design/tokens.css'), 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  '',
);

function tokensIn(selector: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([^{}]+)\{([^}]*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(css))) {
    if (m[1].trim() !== selector) continue;
    for (const d of m[2].matchAll(/(--u-[\w-]+)\s*:\s*([^;]+);/g)) out[d[1]] = d[2].trim();
  }
  return out;
}

const THEMED = [
  'bg', 'surface', 'surface-2', 'border', 'text', 'text-muted', 'primary', 'primary-fill', 'on-primary',
  'accent', 'success', 'xp', 'danger', 'focus', 'shadow-1', 'shadow-2',
].map((n) => `--u-${n}`);

describe('Ustaad tokens', () => {
  const dark = tokensIn(':root');
  const light = tokensIn(":root[data-theme='light']");

  it('defines every themed token for dark', () => {
    for (const t of THEMED) expect(dark[t], t).toBeTruthy();
  });

  it('gives every dark colour/elevation token a light counterpart', () => {
    for (const t of THEMED) expect(light[t], `light ${t}`).toBeTruthy();
  });

  it('light overrides only tokens that exist in dark', () => {
    for (const t of Object.keys(light)) expect(dark[t], t).toBeTruthy();
  });

  it('defines spacing, radius and motion tokens', () => {
    for (let i = 1; i <= 8; i++) expect(dark[`--u-space-${i}`]).toBeTruthy();
    for (const t of ['--u-radius-sm', '--u-radius', '--u-radius-lg', '--u-dur-fast', '--u-dur', '--u-dur-slow', '--u-ease'])
      expect(dark[t], t).toBeTruthy();
  });
});
