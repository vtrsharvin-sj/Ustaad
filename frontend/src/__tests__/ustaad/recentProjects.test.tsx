// @vitest-environment jsdom
// Task 5.13: recent projects section shows real projects only, with loading, empty, error states.
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RecentProjects, relativeTime } from '../../ustaad/components/Dashboard/RecentProjects';
import { setUstaadLanguage } from '../../ustaad/i18n/instance';
import { initStorage, resetStorageForTests } from '../../ustaad/services/storage/db';
import type { ProjectDoc } from '../../ustaad/services/storage/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const text = () => host.textContent ?? '';

const proj = (id: string, name: string, ago: number, extra: Partial<ProjectDoc> = {}): ProjectDoc => ({
  id,
  name,
  board: 'arduino-uno',
  createdAt: new Date(Date.now() - ago - 1000).toISOString(),
  updatedAt: new Date(Date.now() - ago).toISOString(),
  payload: {},
  ...extra,
});

async function render() {
  await act(async () => {
    root.render(
      <MemoryRouter>
        <RecentProjects />
      </MemoryRouter>,
    );
  });
}

beforeEach(async () => {
  resetStorageForTests();
  await setUstaadLanguage('en-IN');
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe('RecentProjects', () => {
  it('shows a loading skeleton before storage resolves', () => {
    act(() => {
      root.render(
        <MemoryRouter>
          <RecentProjects />
        </MemoryRouter>,
      );
    });
    expect(host.querySelector('[aria-busy="true"]')).not.toBeNull();
  });

  it('empty: honest copy and a real action to the Circuit Playground, no fake cards', async () => {
    await render();
    expect(text()).toContain('No projects yet');
    expect(host.querySelectorAll('.u-recent__card').length).toBe(0);
    expect(host.querySelector<HTMLAnchorElement>('a[href="/playground"]')?.textContent).toContain('Circuit Playground');
    // "View all" appears only when there is something to view.
    expect(host.querySelector('a[href="/projects"]')).toBeNull();
  });

  it('populated: newest 3 of 4, relative time, thumbnail or board art, no dead links', async () => {
    const repos = await initStorage();
    const h = 3600_000;
    await repos.projects.put(proj('a', 'Oldest', 90 * h));
    await repos.projects.put(proj('b', 'Blinker', 3 * h, { thumbnail: 'data:image/png;base64,AAAA' }));
    await repos.projects.put(proj('c', 'Alarm', 1 * h, { board: 'esp32' }));
    await repos.projects.put(proj('d', 'Sensor', 26 * h, { board: 'arduino-mega' }));
    await render();
    const names = [...host.querySelectorAll('.u-recent__name')].map((n) => n.textContent);
    expect(names).toEqual(['Alarm', 'Blinker', 'Sensor']);
    expect(text()).toContain('3 hours ago');
    expect(text()).toContain('ESP32');
    expect(host.querySelectorAll('img[src^="data:image/png"]').length).toBe(1);
    expect(host.querySelectorAll('.u-recent__thumb svg').length).toBe(2);
    // My Projects and the project workspace exist (Phase 7): every card opens its project, and View all
    // goes to the list. No other link is rendered.
    const hrefs = [...host.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(hrefs.sort()).toEqual(['/projects', '/projects/b', '/projects/c', '/projects/d']);
  });

  it('error: shows an alert with Retry that recovers', async () => {
    const repos = await initStorage();
    const orig = repos.projects.list;
    repos.projects.list = () => Promise.reject(new Error('disk gone'));
    await render();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('disk gone');
    repos.projects.list = orig;
    const retry = [...host.querySelectorAll('button')].find((b) => b.textContent?.includes('Retry'));
    await act(async () => {
      retry!.click();
    });
    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(text()).toContain('No projects yet');
  });

  it('relativeTime follows the language', () => {
    const now = Date.parse('2026-01-01T12:00:00Z');
    expect(relativeTime('2026-01-01T09:00:00Z', 'en-IN', now)).toBe('3 hours ago');
    expect(relativeTime('2026-01-01T09:00:00Z', 'hi-IN', now)).not.toBe('3 hours ago');
  });
});
