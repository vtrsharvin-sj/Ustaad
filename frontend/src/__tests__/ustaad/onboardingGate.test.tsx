// @vitest-environment jsdom
// Task 5.9: '/' redirects to /onboarding on first run, never shows the page while loading.
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { OnboardingGate, isOnboarded } from '../../ustaad/components/OnboardingGate';
import { UstaadProviders } from '../../ustaad/components/UstaadProviders';
import { progressStore } from '../../ustaad/services/progressStore';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  localStorage.clear();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const tree = (
  <UstaadProviders>
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<OnboardingGate><div>dashboard</div></OnboardingGate>} />
        <Route path="/onboarding" element={<div>onboarding-page</div>} />
      </Routes>
    </MemoryRouter>
  </UstaadProviders>
);

describe('isOnboarded', () => {
  it('is true with onboardedAt or existing progress, false otherwise', () => {
    expect(isOnboarded({ events: [] })).toBe(false);
    expect(isOnboarded({ events: [], onboardedAt: '2025-01-01T00:00:00Z' })).toBe(true);
    expect(isOnboarded({ events: [{ k: 'lesson', key: 'l1', at: 'x' }] })).toBe(true);
  });
});

describe('OnboardingGate', () => {
  // One file-level store: the redirect case runs first, the onboarded case after.
  it('shows a loading cover, then redirects first-run learners; never renders the page', async () => {
    await act(async () => {
      root.render(tree);
    });
    expect(host.textContent).not.toContain('dashboard');
    await act(async () => {
      await progressStore.init();
    });
    expect(host.textContent).toContain('onboarding-page');
    expect(host.textContent).not.toContain('dashboard');
  });

  it('renders the page once onboarded', async () => {
    await progressStore.setOnboarded();
    await act(async () => {
      root.render(tree);
    });
    expect(host.textContent).toContain('dashboard');
  });
});
