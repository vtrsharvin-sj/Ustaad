// @vitest-environment jsdom
// Task 5.9: onboarding flow, preference-to-defaults mapping, Tamil switch, skip defaults.
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Onboarding } from '../../ustaad/pages/Onboarding';
import { autoNarrationFor, cleanName, difficultyFor } from '../../ustaad/pages/onboardingModel';
import { progressStore } from '../../ustaad/services/progressStore';
import { loadPrefs } from '../../ustaad/services/storage/prefs';
import { setUstaadLanguage } from '../../ustaad/i18n/instance';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}
const where = () => document.querySelector('[data-testid=where]')?.textContent;
const primary = () => document.querySelector<HTMLButtonElement>('.u-onb__nav .uc-btn--primary')!;
const click = async (el: Element | null | undefined) => {
  await act(async () => {
    (el as HTMLElement).click();
  });
};
const radio = (name: string, i: number) => document.querySelectorAll<HTMLInputElement>(`input[name=${name}]`)[i];
const h1 = () => document.querySelector('h1')?.textContent ?? '';

async function mount() {
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={['/onboarding']}>
        <Where />
        <Routes>
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="*" element={null} />
        </Routes>
      </MemoryRouter>,
    );
  });
  await act(async () => {
    await progressStore.init();
  });
}

beforeEach(async () => {
  localStorage.clear();
  await setUstaadLanguage('en-IN');
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe('onboarding model', () => {
  it('maps experience to wiring difficulty and preference to narration', () => {
    expect(difficultyFor('beginner')).toBe('guided');
    expect(difficultyFor('some')).toBe('practice');
    expect(difficultyFor('programmer')).toBe('challenge');
    expect(autoNarrationFor('voice')).toBe(true);
    expect(autoNarrationFor('text')).toBe(false);
    expect(autoNarrationFor('hands-on')).toBe(false);
  });
  it('cleans display names', () => {
    expect(cleanName('  Asha   Rao ')).toBe('Asha Rao');
    expect(cleanName('   ')).toBeUndefined();
    expect(cleanName('x'.repeat(80))?.length).toBe(40);
  });
});

describe('onboarding flow', () => {
  it('switches all following text to Tamil immediately and finishes with the chosen defaults', async () => {
    await mount();
    expect(h1()).toBe('Choose your language');
    expect(document.querySelectorAll('[role=radiogroup] input[type=radio]').length).toBe(3);
    await click(radio('onb-lang', 2));
    expect(h1()).toBe('உங்கள் மொழியைத் தேர்ந்தெடுங்கள்');
    expect(document.documentElement.lang).toBe('ta');
    expect(document.querySelector('[role=progressbar]')?.getAttribute('aria-valuenow')).toBe('1');

    await click(primary());
    expect(document.querySelector('[role=progressbar]')?.getAttribute('aria-valuenow')).toBe('2');
    await click(radio('onb-experience', 1)); // some electronics
    await click(primary());
    await click(radio('onb-preference', 1)); // voice and text
    await click(primary());

    const input = document.querySelector<HTMLInputElement>('input[type=text]')!;
    expect(document.querySelector(`label[for="${input.id}"]`)).toBeTruthy();
    expect(document.querySelector('.u-onb__notice')?.textContent).toBeTruthy();
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      setter.call(input, '  Anbu ');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await click(primary());
    await act(async () => {
      await progressStore.flush();
    });

    expect(where()).toBe('/learn/l1');
    const doc = progressStore.getSnapshot().doc;
    expect(doc.onboardedAt).toBeTruthy();
    expect(doc.profile).toMatchObject({ experience: 'some', preference: 'voice', displayName: 'Anbu' });
    const prefs = loadPrefs();
    expect(prefs.lang).toBe('ta-IN');
    expect(prefs.narration.auto).toBe(true);
    expect(prefs.wiringDifficulty).toBe('practice');
  });

  it('Back returns to the previous step and keeps the choice', async () => {
    await mount();
    await click(primary());
    await click(radio('onb-experience', 2));
    await click(document.querySelector('.u-onb__nav .uc-btn--ghost'));
    expect(h1()).toBe('Choose your language');
    await click(primary());
    expect(radio('onb-experience', 2).checked).toBe(true);
  });

  it('text and hands-on keep narration off; programmer gets challenge', async () => {
    await mount();
    await click(primary());
    await click(radio('onb-experience', 2));
    await click(primary());
    await click(radio('onb-preference', 2)); // hands-on
    await click(primary());
    await click(primary());
    await act(async () => {
      await progressStore.flush();
    });
    expect(loadPrefs().narration.auto).toBe(false);
    expect(loadPrefs().wiringDifficulty).toBe('challenge');
    expect(progressStore.getSnapshot().doc.profile.preference).toBe('hands-on');
  });

  it('Skip saves English, beginner, text and goes to /', async () => {
    await setUstaadLanguage('hi-IN');
    await mount();
    const skip = document.querySelector<HTMLButtonElement>('.u-onb__top button')!;
    await click(skip);
    await act(async () => {
      await progressStore.flush();
    });
    expect(where()).toBe('/');
    const doc = progressStore.getSnapshot().doc;
    expect(doc.onboardedAt).toBeTruthy();
    expect(doc.profile).toMatchObject({ experience: 'beginner', preference: 'text' });
    expect(loadPrefs()).toMatchObject({ lang: 'en-IN', wiringDifficulty: 'guided', narration: { auto: false } });
  });
});
