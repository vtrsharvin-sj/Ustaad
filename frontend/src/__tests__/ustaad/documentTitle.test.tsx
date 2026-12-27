// @vitest-environment jsdom
// Task 21.3: every Ustaad route sets a distinct, localised browser title and restores it on unmount.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { useDocumentTitle } from '../../ustaad/hooks/useDocumentTitle';
import { setUstaadLanguage, ustaadI18n } from '../../ustaad/i18n/instance';
import en from '../../ustaad/i18n/en.json';
import hi from '../../ustaad/i18n/hi.json';
import ta from '../../ustaad/i18n/ta.json';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Page({ title }: { title: string | null }) {
  useDocumentTitle(title);
  return null;
}

let host: HTMLDivElement;
let root: Root;
beforeEach(async () => {
  document.title = 'Velxio';
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await setUstaadLanguage('en-IN');
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe('useDocumentTitle', () => {
  it('sets "<page> â€” <app>" and restores the previous title on unmount', () => {
    act(() => root.render(<Page title="Learning Path" />));
    expect(document.title).toBe('Learning Path \u2014 Ustaad');
    act(() => root.unmount());
    expect(document.title).toBe('Velxio');
    root = createRoot(host);
  });

  it('leaves the title alone for null', () => {
    act(() => root.render(<Page title={null} />));
    expect(document.title).toBe('Velxio');
  });

  it('follows a language change with the localised app name', async () => {
    act(() => root.render(<Page title="X" />));
    await act(async () => { await setUstaadLanguage('ta-IN'); });
    expect(document.title.endsWith(`\u2014 ${ta.app.name}`)).toBe(true);
    expect(ustaadI18n.language).toBe('ta');
  });

  it('page title keys exist and differ per route in en, hi and ta', () => {
    for (const res of [en, hi, ta]) {
      const titles = [res.nav.dashboard, res.nav.learningPath, res.nav.about, res.title.welcome, res.notFound.title];
      expect(titles.every((s) => s && s.trim().length > 0)).toBe(true);
      expect(new Set(titles).size).toBe(titles.length);
    }
  });
});