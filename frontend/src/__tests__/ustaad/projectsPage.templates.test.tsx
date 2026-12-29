// @vitest-environment jsdom
// Task 15.1: My Projects page. Templates in the empty state, real actions only, and the delete confirmation.
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { UstaadProviders } from '../../ustaad/components/UstaadProviders';
import { setUstaadLanguage } from '../../ustaad/i18n/instance';
import { Projects } from '../../ustaad/pages/Projects';
import { resetProjectsStoreForTests } from '../../ustaad/services/projectsStore';
import { initStorage, resetStorageForTests } from '../../ustaad/services/storage/db';
import type { ProjectDoc } from '../../ustaad/services/storage/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement;
let root: Root;

const proj = (id: string, name: string, board = 'arduino-uno'): ProjectDoc => ({
  id,
  name,
  board,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: new Date(Date.now() - 3600_000).toISOString(),
  payload: { files: {}, components: [], wires: [], boards: [] },
});

const flush = async () => {
  for (let i = 0; i < 5; i++) await act(async () => new Promise((r) => setTimeout(r, 0)));
};

async function render() {
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={['/projects']}>
        <UstaadProviders>
          <Routes>
            <Route path="/projects" element={<Projects />} />
            <Route path="/projects/:id" element={<p data-testid="opened">opened</p>} />
          </Routes>
        </UstaadProviders>
      </MemoryRouter>,
    );
  });
  await flush();
}

const buttons = (label: string, scope: ParentNode = document) =>
  [...scope.querySelectorAll('button')].filter((b) => (b.getAttribute('aria-label') ?? b.textContent ?? '').includes(label));

beforeEach(async () => {
  localStorage.clear();
  resetStorageForTests();
  resetProjectsStoreForTests();
  await setUstaadLanguage('en-IN');
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe('My Projects page', () => {
  it('shows the empty state, all 15 starter projects in display order, and Import', async () => {
    await render();
    expect(host.querySelector('h1')?.textContent).toBe('My Projects');
    expect(host.textContent).toContain('No projects yet');
    const tpl = [...host.querySelectorAll('.u-ptpl__name')].map((n) => n.textContent);
    expect(tpl).toEqual([
      'What a resistor does', 'Follow the current', 'A button as a switch',
      'Turn a potentiometer', 'PWM LED dimmer', 'Mix RGB colours',
      'Servo position', 'Light sensor', 'Automatic night light',
      'Blinking LED', 'Traffic light', 'Push-button LED',
      'Temperature monitor', 'Ultrasonic distance', 'Buzzer alarm',
    ]);
    expect(buttons('Import project', host)).toHaveLength(1);
    // No raw translation keys anywhere.
    expect(host.textContent).not.toMatch(/projects\.[a-z]/);
  });

  it('a template creates a project and opens it', async () => {
    await render();
    const card = [...host.querySelectorAll<HTMLButtonElement>('.u-ptpl__card')].find((b) => b.textContent?.includes('Traffic light'))!;
    await act(async () => card.click());
    await flush();
    expect(host.querySelector('[data-testid="opened"]')).not.toBeNull();
    const list = await (await initStorage()).projects.list();
    expect(list.map((p) => p.name)).toEqual(['Traffic light']);
    expect(list[0].payload.templateLessonId).toBe('l20');
  });

  it('lists projects with search, and delete asks first, starting on Cancel', async () => {
    const repos = await initStorage();
    await repos.projects.put(proj('a', 'Blink'));
    await repos.projects.put(proj('b', 'Doorbell', 'esp32'));
    await render();
    expect([...host.querySelectorAll('.u-pcard__name')].map((n) => n.textContent).sort()).toEqual(['Blink', 'Doorbell']);
    expect(host.textContent).toContain('2 projects');

    // Open the card menu and choose Delete.
    await act(async () => buttons('Actions for Blink', host)[0].click());
    const del = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((m) => m.textContent?.includes('Delete'))!;
    expect(del).toBeTruthy();
    await act(async () => del.click());
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain('Delete “Blink”?');
    expect(document.activeElement?.textContent).toBe('Cancel');

    // Cancel keeps it.
    await act(async () => buttons('Cancel', dialog)[0].click());
    await flush();
    expect((await repos.projects.list()).length).toBe(2);

    // Confirm removes it from storage and the list.
    await act(async () => buttons('Actions for Blink', host)[0].click());
    await act(async () => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((m) => m.textContent?.includes('Delete'))!.click());
    await act(async () => buttons('Delete project', document.querySelector('[role="dialog"]')!)[0].click());
    await flush();
    expect((await repos.projects.list()).map((p) => p.id)).toEqual(['b']);
    expect([...host.querySelectorAll('.u-pcard__name')].map((n) => n.textContent)).toEqual(['Doorbell']);
  });
});
