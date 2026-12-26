// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import en from '../../ustaad/i18n/en.json';
import hi from '../../ustaad/i18n/hi.json';
import ta from '../../ustaad/i18n/ta.json';
import { setUstaadLanguage, ustaadI18n } from '../../ustaad/i18n/instance';
import { loadPrefs } from '../../ustaad/services/storage/prefs';

function flatten(o: unknown, prefix = '', out: Record<string, string> = {}): Record<string, string> {
  for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object') flatten(v, key, out);
    else out[key] = String(v);
  }
  return out;
}
const vars = (s: string) => [...s.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]).sort();

const fEn = flatten(en);

describe.each([
  ['hi', hi],
  ['ta', ta],
])('i18n parity: %s', (_name, res) => {
  const f = flatten(res);
  it('has every English key, non-empty, and no extras', () => {
    expect(Object.keys(f).sort()).toEqual(Object.keys(fEn).sort());
    for (const k of Object.keys(fEn)) expect(f[k].trim(), k).not.toBe('');
  });
  it('contains no placeholder question marks or mojibake', () => {
    for (const [k, v] of Object.entries(f)) {
      expect(v, k).not.toMatch(/\?\?|Ã|â€|\uFFFD/);
    }
  });
  it('uses the same interpolation variables', () => {
    for (const k of Object.keys(fEn)) expect(vars(f[k]), k).toEqual(vars(fEn[k]));
  });
});

describe('setUstaadLanguage', () => {
  beforeEach(() => localStorage.clear());

  it('sets document lang, persists prefs and translates', async () => {
    await setUstaadLanguage('hi-IN');
    expect(document.documentElement.lang).toBe('hi');
    expect(loadPrefs().lang).toBe('hi-IN');
    expect(ustaadI18n.t('nav.dashboard')).toBe(hi.nav.dashboard);
    await setUstaadLanguage('ta-IN');
    expect(document.documentElement.lang).toBe('ta');
    await setUstaadLanguage('en-IN');
    expect(document.documentElement.lang).toBe('en');
  });

  it('pluralises unlock text', async () => {
    await setUstaadLanguage('en-IN');
    expect(ustaadI18n.t('lesson.unlock.both', { count: 1, level: 2, num: 20 })).toBe(
      'Complete 1 more Module 2 topic and the Module 2 assessment (Topic 20)',
    );
    expect(ustaadI18n.t('lesson.unlock.both', { count: 3, level: 1, num: 10 })).toBe(
      'Complete 3 more Module 1 topics and the Module 1 assessment (Topic 10)',
    );
  });
});
