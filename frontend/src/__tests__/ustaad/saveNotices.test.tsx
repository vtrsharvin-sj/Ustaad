// @vitest-environment jsdom
// Task 15.3: a failed save is announced once. A full disk shows one persistent notice with Export, other
// failures are announced from the second attempt, and a later successful save removes the notice.
// (Regression: ProgressNotifier used to post a second, generic "could not be saved" for the same failure.)
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ProgressNotifier } from '../../ustaad/components/ProgressNotifier';
import { UstaadI18nProvider } from '../../ustaad/i18n/UstaadI18nProvider';
import { setUstaadLanguage } from '../../ustaad/i18n/instance';
import { notifications } from '../../ustaad/services/notifications';
import { clearSaveFailure, reportSaveFailure } from '../../ustaad/services/saveNotices';
import { saveStatus } from '../../ustaad/services/saveStatus';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement;
let root: Root;
const all = () => {
  const s = notifications.getSnapshot();
  return [...s.visible, ...s.queued];
};

beforeEach(async () => {
  await setUstaadLanguage('en-IN');
  notifications.dismissAll();
  saveStatus.reset();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<UstaadI18nProvider><ProgressNotifier /></UstaadI18nProvider>));
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  notifications.dismissAll();
});

describe('save failure notices', () => {
  it('a full disk gives exactly one persistent notice with Export, removed after a good save', async () => {
    await act(async () => {
      saveStatus.set('error');
      reportSaveFailure({ quota: true, error: new Error('full'), attempt: 1 }, 'Robot');
    });
    const items = all();
    expect(items).toHaveLength(1);
    expect(items[0].severity).toBe('error');
    expect(items[0].title).toMatch(/storage is full/i);
    expect(items[0].duration).toBe(0);
    expect(items[0].action?.label).toBe('Export project');
    await act(async () => {
      saveStatus.set('saved');
      clearSaveFailure();
    });
    expect(all()).toHaveLength(0);
  });

  it('other failures are announced once, from the second consecutive failure', async () => {
    await act(async () => {
      saveStatus.set('error');
      reportSaveFailure({ quota: false, error: new Error('x'), attempt: 1 });
    });
    expect(all()).toHaveLength(0);
    await act(async () => reportSaveFailure({ quota: false, error: new Error('x'), attempt: 2 }));
    await act(async () => reportSaveFailure({ quota: false, error: new Error('x'), attempt: 3 }));
    expect(all()).toHaveLength(1);
  });
});
