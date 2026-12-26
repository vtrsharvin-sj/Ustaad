// @vitest-environment jsdom
// Task 19.8: replaying onboarding pre-fills the saved answers and never touches progress, projects or lastLesson.
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Onboarding } from '../../ustaad/pages/Onboarding';
import { progressStore } from '../../ustaad/services/progressStore';
import { initStorage } from '../../ustaad/services/storage/db';
import { loadPrefs, updatePrefs } from '../../ustaad/services/storage/prefs';
import { setUstaadLanguage } from '../../ustaad/i18n/instance';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

function Where() {
  const l = useLocation();
  return <div data-testid="where">{l.pathname}</div>;
}
const where = () => document.querySelector('[data-testid=where]')?.textContent;
const primary = () => document.querySelector<HTMLButtonElement>('.u-onb__nav .uc-btn--primary')!;
const click = async (el: Element | null | undefined) => {
  await act(async () => {
    (el as HTMLElement).click();
  });
};
const radio = (name: string, i: number) => document.querySelectorAll<HTMLInputElement>(`input[name=${name}]`)[i];

async function seed() {
  await progressStore.init();
  await progressStore.setOnboarded({ experience: 'programmer', preference: 'voice', displayName: 'Meena' });
  await progressStore.recordEvents([{ k: 'lesson', key: 'l1' } as never, { k: 'lesson', key: 'l2' } as never]);
  const repos = await initStorage();
  const now = new Date().toISOString();
  await repos.projects.put({ id: 'p1', name: 'Mine', board: 'arduino-uno', createdAt: now, updatedAt: now, payload: {} });
  updatePrefs({ lastLesson: { id: 'l2', step: 1 }, lang: 'ta-IN' });
  await progressStore.flush();
}

async function snapshot() {
  await progressStore.flush();
  const repos = await initStorage();
  const doc = progressStore.getSnapshot().doc;
  return {
    events: structuredClone(doc.events),
    unlocked: structuredClone(doc.unlockedLevels),
    onboardedAt: doc.onboardedAt,
    projects: structuredClone(await repos.projects.list()),
    lastLesson: loadPrefs().lastLesson,
  };
}

async function mount(search = '?replay=1') {
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={[`/onboarding${search}`]}>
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
  await setUstaadLanguage('ta-IN');
  await seed();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe('replay onboarding', () => {
  it('pre-fills the current experience, preference and name', async () => {
    await mount();
    await click(primary()); // language -> experience
    expect(radio('onb-experience', 2).checked).toBe(true);
    await click(primary());
    expect(radio('onb-preference', 1).checked).toBe(true);
    await click(primary());
    expect(document.querySelector<HTMLInputElement>('input[type=text]')!.value).toBe('Meena');
  });

  it('finish updates profile and prefs only, and returns to /', async () => {
    const before = await snapshot();
    await mount();
    await click(primary());
    await click(radio('onb-experience', 0));
    await click(primary());
    await click(radio('onb-preference', 0));
    await click(primary());
    await click(primary());
    expect(where()).toBe('/');
    const after = await snapshot();
    expect(after).toEqual(before);
    expect(progressStore.getSnapshot().doc.profile).toMatchObject({ experience: 'beginner', preference: 'text' });
    expect(loadPrefs().wiringDifficulty).toBe('guided');
  });

  it('skip leaves everything unchanged, including a previewed language', async () => {
    const before = await snapshot();
    const profileBefore = structuredClone(progressStore.getSnapshot().doc.profile);
    const prefsBefore = loadPrefs();
    await mount();
    await click(radio('onb-lang', 0)); // preview English
    await click(document.querySelector('.u-onb__top button'));
    expect(where()).toBe('/');
    expect(await snapshot()).toEqual(before);
    expect(progressStore.getSnapshot().doc.profile).toEqual(profileBefore);
    expect(loadPrefs()).toEqual(prefsBefore);
  });
});
