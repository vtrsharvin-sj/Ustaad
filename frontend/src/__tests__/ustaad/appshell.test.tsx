// @vitest-environment jsdom
// Task 3.10: AppShell navigation (aria-current, route-derived items) and drawer focus trap.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppShell } from '../../ustaad/components/AppShell/AppShell';
import { Drawer } from '../../ustaad/components/AppShell/Drawer';
import { NAV_ITEMS, visibleNav } from '../../ustaad/components/AppShell/navConfig';
import { initialsOf } from '../../ustaad/components/AppShell/ProfileMenu';
import { UstaadI18nProvider } from '../../ustaad/i18n/UstaadI18nProvider';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const renderShell = async (path: string) => {
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/" element={<h1>home</h1>} />
            <Route path="/about" element={<h1>about</h1>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
  });
};

describe('nav config', () => {
  it('marks only registered routes available', () => {
    const avail = NAV_ITEMS.filter((i) => i.available).map((i) => i.path).sort();
    // Every planned destination has a page since Phase 7 (My Projects, Playground, Settings).
    expect(avail).toEqual(['/', '/about', '/achievements', '/concept-lab', '/learn', '/playground', '/projects', '/settings']);
    expect(visibleNav('primary').map((i) => i.id)).toEqual(['dashboard', 'learn', 'projects', 'playground', 'concept-lab', 'achievements', 'settings']);
    expect(visibleNav('footer').map((i) => i.id)).toEqual(['about']);
  });
  it('leaves out items whose page is not registered', () => {
    const items = NAV_ITEMS.map((i) => (i.id === 'playground' ? { ...i, available: false } : i));
    expect(visibleNav('primary', items).map((i) => i.id)).not.toContain('playground');
  });
  it('derives initials without placeholders', () => {
    expect(initialsOf('Priya Nair')).toBe('PN');
    expect(initialsOf('learner')).toBe('L');
  });
});

describe('AppShell', () => {
  it('sets aria-current="page" on the active item only', async () => {
    await renderShell('/about');
    const current = host.querySelectorAll('.u-side a[aria-current="page"]');
    expect(current).toHaveLength(1);
    expect(current[0].getAttribute('href')).toBe('/about');
    expect(host.querySelector('.u-side a[href="/"]')?.getAttribute('aria-current')).toBeNull();
    expect(host.querySelector('.u-nav__item.is-active')).toBe(current[0]);
  });
  it('renders a link for every registered page plus the simulator', async () => {
    await renderShell('/');
    for (const path of ['/', '/learn', '/projects', '/playground', '/achievements', '/settings', '/about']) {
      expect(host.querySelector(`.u-side a[href="${path}"]`), path).toBeTruthy();
    }
    expect(host.querySelector('.u-side a[href^="/learn/"][href*="simulator=1"]')).toBeTruthy();
  });
  it('shows "Learner" when there is no display name', async () => {
    await renderShell('/');
    // Named by its content: the visible name first, then the visually hidden purpose.
    const btn = host.querySelector('.u-profile');
    expect(btn?.getAttribute('aria-label')).toBeNull();
    expect(btn?.textContent).toMatch(/Learner, Profile menu/);
  });
});

describe('Drawer', () => {
  it('traps focus, closes on Escape and returns focus to the opener', async () => {
    const opener = document.createElement('button');
    document.body.appendChild(opener);
    opener.focus();
    let closed = 0;
    await act(async () => {
      root.render(
        <MemoryRouter>
          <UstaadI18nProvider>
            <Drawer open onClose={() => closed++} />
          </UstaadI18nProvider>
        </MemoryRouter>,
      );
    });
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog).toBeTruthy();
    expect(dialog.contains(document.activeElement)).toBe(true);

    const focusables = Array.from(dialog.querySelectorAll<HTMLElement>('a[href], button'));
    const last = focusables[focusables.length - 1];
    last.focus();
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    await act(async () => { document.dispatchEvent(tab); });
    expect(tab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(focusables[0]);

    const shiftTab = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
    await act(async () => { document.dispatchEvent(shiftTab); });
    expect(document.activeElement).toBe(last);

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(closed).toBe(1);

    await act(async () => {
      root.render(
        <MemoryRouter>
          <UstaadI18nProvider>
            <Drawer open={false} onClose={() => {}} />
          </UstaadI18nProvider>
        </MemoryRouter>,
      );
    });
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });
});
