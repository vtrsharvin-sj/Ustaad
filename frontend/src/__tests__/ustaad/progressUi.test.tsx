// @vitest-environment jsdom
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { notifications } from '../../ustaad/services/notifications';
import { ProgressNotifier } from '../../ustaad/components/ProgressNotifier';
import { RecoveryBanner } from '../../ustaad/components/AppShell/RecoveryBanner';
import { UstaadProviders } from '../../ustaad/components/UstaadProviders';
import { progressStore } from '../../ustaad/services/progressStore';
import { clearRecoveryState, loadProgress } from '../../ustaad/services/storage/migrations';
import { createMemoryRepos } from '../../ustaad/services/storage/memoryRepo';
import { setUstaadLanguage } from '../../ustaad/i18n/instance';
import { useProgress } from '../../ustaad/hooks/useProgress';
import { usePrefs } from '../../ustaad/hooks/usePrefs';
import { updatePrefs } from '../../ustaad/services/storage/prefs';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement;
let root: Root;
const render = async (ui: ReactNode) => {
  await act(async () => {
    root.render(ui);
  });
};
const text = () => document.body.textContent ?? '';
const probe = () => document.querySelector('[data-testid=probe]')?.textContent ?? '';

function Probe() {
  const p = useProgress();
  const [prefs] = usePrefs();
  return <div data-testid="probe">{`${p.loading}|${p.xp}|${p.stats.lessonsCompleted}|${prefs.lang}`}</div>;
}

describe('progress UI wiring', () => {
  beforeEach(async () => {
    localStorage.clear();
    clearRecoveryState();
    await setUstaadLanguage('en-IN');
  });
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  it('toasts +XP only for a real new award, and hooks reflect the store', async () => {
    await render(
      <UstaadProviders>
        <Probe />
      </UstaadProviders>,
    );
    await act(async () => {
      await progressStore.init();
    });
    const before = progressStore.getSnapshot().doc.events.length;
    await act(async () => {
      await progressStore.recordEvents([{ k: 'quiz', key: 'zz#1' }]);
    });
    expect(text()).toContain('+10 XP');
    expect(progressStore.getSnapshot().doc.events.length).toBe(before + 1);
    // Duplicate: no second toast.
    await act(async () => {
      await progressStore.recordEvents([{ k: 'quiz', key: 'zz#1' }]);
    });
    expect(text().split('+10 XP').length - 1).toBe(1);
    expect(probe()).toMatch(/^false\|\d+\|/);
    // Preferences are reactive.
    await act(async () => {
      updatePrefs({ lang: 'ta-IN' });
    });
    expect(probe()).toMatch(/ta-IN$/);
  });

  it('shows no partial XP toast when an award completes a topic (the topic screen shows the total)', async () => {
    await render(
      <UstaadProviders>
        <Probe />
      </UstaadProviders>,
    );
    await act(async () => {
      await progressStore.init();
    });
    await act(async () => {
      notifications.dismissAll();
    });
    await act(async () => {
      await progressStore.recordEvents([{ k: 'step', key: 'l3#0', assisted: false }, { k: 'lesson', key: 'l3' }]);
    });
    expect(text()).not.toMatch(/\+\d+ XP/);
  });

  it('shows a recovery banner with a raw-data download after a failed migration', async () => {
    await loadProgress(createMemoryRepos(), { storage: { getItem: () => '{bad' } });
    await render(
      <UstaadProviders>
        <RecoveryBanner />
        <ProgressNotifier />
      </UstaadProviders>,
    );
    expect(text()).toMatch(/could not be read/i);
    const btn = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Download raw data');
    expect(btn).toBeTruthy();
  });
});
