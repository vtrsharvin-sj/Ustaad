// @vitest-environment jsdom
// Task 15.1: My Projects page (list, search, sort, filter, create, rename, duplicate, delete with confirmation).
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Projects } from '../../ustaad/pages/Projects';
import { setUstaadLanguage } from '../../ustaad/i18n/instance';
import { registerProjectAction, registerProjectImporter, registerProjectTemplates } from '../../ustaad/services/projectActions';
import { resetProjectsStoreForTests } from '../../ustaad/services/projectsStore';
import { initStorage, resetStorageForTests } from '../../ustaad/services/storage/db';
import type { ProjectDoc } from '../../ustaad/services/storage/types';
import {
  boardsInUse,
  filterProjects,
  sortProjects,
  uniqueName,
  validateProjectName,
} from '../../ustaad/core/projectList';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

const proj = (id: string, name: string, over: Partial<ProjectDoc> = {}): ProjectDoc => ({
  id,
  name,
  board: 'arduino-uno',
  createdAt: '2025-01-01T00:00:00.000Z',
  updatedAt: '2025-01-02T00:00:00.000Z',
  payload: { marker: id },
  ...over,
});

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}

async function seed(list: ProjectDoc[]) {
  const repos = await initStorage();
  for (const p of list) await repos.projects.put(p);
}

async function render() {
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={['/projects']}>
        <Where />
        <Routes>
          <Route path="/projects" element={<Projects />} />
          <Route path="/projects/:id" element={<div>workspace</div>} />
        </Routes>
      </MemoryRouter>,
    );
  });
  await flush();
}
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const q = <T extends Element = HTMLElement>(sel: string) => host.querySelector<T>(sel);
const names = () => Array.from(host.querySelectorAll('.u-pcard__name')).map((n) => n.textContent);
const where = () => q('[data-testid=where]')!.textContent;
const byText = (sel: string, txt: string, scope: ParentNode = document) =>
  Array.from(scope.querySelectorAll<HTMLElement>(sel)).find((e) => e.textContent?.trim() === txt);

async function click(el: Element | null | undefined) {
  expect(el).toBeTruthy();
  await act(async () => { (el as HTMLElement).click(); });
  await flush();
}
async function type(input: HTMLInputElement, value: string) {
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
async function selectOption(sel: HTMLSelectElement, value: string) {
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!;
    setter.call(sel, value);
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  });
}
async function openMenu(projectName: string) {
  const btn = Array.from(host.querySelectorAll<HTMLButtonElement>('.u-pcard__menu')).find((b) =>
    b.getAttribute('aria-label') === `Actions for ${projectName}`,
  );
  await click(btn);
  return document.querySelector('[role=menu]') as HTMLElement;
}

beforeEach(async () => {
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
  document.body.innerHTML = '';
});

describe('project list helpers', () => {
  const a = proj('a', 'Blink LED', { board: 'arduino-uno', updatedAt: '2025-03-01T00:00:00Z', createdAt: '2025-01-01T00:00:00Z' });
  const b = proj('b', 'alarm', { board: 'esp32', updatedAt: '2025-02-01T00:00:00Z', createdAt: '2025-02-01T00:00:00Z' });
  const c = proj('c', 'Zebra 10', { board: 'arduino-uno', updatedAt: '2025-01-01T00:00:00Z', createdAt: '2025-03-01T00:00:00Z' });
  it('filters by name (case-insensitive) and board', () => {
    expect(filterProjects([a, b, c], { query: 'LED' }).map((p) => p.id)).toEqual(['a']);
    expect(filterProjects([a, b, c], { board: 'esp32' }).map((p) => p.id)).toEqual(['b']);
    expect(filterProjects([a, b, c], { query: ' ', board: 'all' })).toHaveLength(3);
  });
  it('sorts by last edited, name and created', () => {
    expect(sortProjects([c, b, a], 'updated').map((p) => p.id)).toEqual(['a', 'b', 'c']);
    expect(sortProjects([c, b, a], 'name').map((p) => p.id)).toEqual(['b', 'a', 'c']);
    expect(sortProjects([a, b, c], 'created').map((p) => p.id)).toEqual(['c', 'b', 'a']);
    expect(boardsInUse([a, b, c])).toEqual(['arduino-uno', 'esp32']);
  });
  it('validates and de-duplicates names', () => {
    expect(validateProjectName('  ', [])).toBe('empty');
    expect(validateProjectName('x'.repeat(61), [])).toBe('tooLong');
    expect(validateProjectName('x'.repeat(60), [])).toBeNull();
    expect(validateProjectName('blink led', ['Blink LED'])).toBe('duplicate');
    expect(uniqueName('Blink', ['Blink', 'Blink 2'])).toBe('Blink 3');
    expect(Array.from(uniqueName('x'.repeat(60), ['x'.repeat(60)])).length).toBeLessThanOrEqual(60);
  });
});

describe('Projects page', () => {
  it('shows the empty state and creates a project with an empty Arduino Uno canvas', async () => {
    await render();
    expect(host.textContent).toContain('No projects yet');
    expect(q('.u-ptool')).toBeNull();
    await click(byText('button', 'Create your first project', host));
    expect(where()).toMatch(/^\/projects\/.+/);
    const stored = (await (await initStorage()).projects.list())[0];
    expect(stored.name).toBe('Untitled project');
    expect(stored.board).toBe('arduino-uno');
    expect((stored.payload.boards as { boardKind: string }[])[0].boardKind).toBe('arduino-uno');
    expect(stored.payload.components).toEqual([]);
    expect(stored.payload.wires).toEqual([]);
  });

  it('lists projects newest first with counts, then searches, filters by board and sorts', async () => {
    await seed([
      proj('1', 'Blink LED', { updatedAt: '2025-01-03T00:00:00Z' }),
      proj('2', 'Alarm', { board: 'esp32', updatedAt: '2025-01-05T00:00:00Z' }),
      proj('3', 'Traffic', { updatedAt: '2025-01-04T00:00:00Z' }),
    ]);
    await render();
    expect(names()).toEqual(['Alarm', 'Traffic', 'Blink LED']);
    expect(q('.u-projects__count')!.textContent).toBe('3 projects');

    await type(q<HTMLInputElement>('input[type=search]')!, 'blInk');
    expect(names()).toEqual(['Blink LED']);
    expect(q('.u-projects__count')!.textContent).toBe('Showing 1 of 3');
    await type(q<HTMLInputElement>('input[type=search]')!, 'zzz');
    expect(host.textContent).toContain('No projects match');
    await click(byText('button', 'Clear filters', host));
    expect(names()).toHaveLength(3);

    const selects = host.querySelectorAll<HTMLSelectElement>('select');
    await selectOption(selects[0], 'esp32');
    expect(names()).toEqual(['Alarm']);
    await selectOption(selects[0], 'all');
    await selectOption(selects[1], 'name');
    expect(names()).toEqual(['Alarm', 'Blink LED', 'Traffic']);
  });

  it('renames with validation, then duplicates, without touching other projects', async () => {
    await seed([proj('1', 'Blink LED'), proj('2', 'Alarm')]);
    await render();

    let menu = await openMenu('Blink LED');
    await click(byText('[role=menuitem]', 'Rename', menu));
    const input = document.querySelector<HTMLInputElement>('[role=dialog] input')!;
    expect(document.activeElement).toBe(input);
    await type(input, '   ');
    expect(document.querySelector('[role=dialog] [role=alert]')!.textContent).toContain('Enter a name');
    await type(input, 'alarm');
    expect(document.querySelector('[role=dialog] [role=alert]')!.textContent).toContain('already has this name');
    await type(input, 'x'.repeat(61));
    expect(document.querySelector('[role=dialog] [role=alert]')!.textContent).toContain('60');
    await type(input, 'Fade LED');
    await click(document.querySelector('[role=dialog] button[type=submit]'));
    expect(document.querySelector('[role=dialog]')).toBeNull();
    expect(names()).toContain('Fade LED');
    const repos = await initStorage();
    expect((await repos.projects.get('1'))!.name).toBe('Fade LED');
    expect((await repos.projects.get('1'))!.payload).toEqual({ marker: '1' });

    menu = await openMenu('Fade LED');
    await click(byText('[role=menuitem]', 'Duplicate', menu));
    expect(names()).toContain('Fade LED copy');
    const all = await repos.projects.list();
    expect(all).toHaveLength(3);
    const copy = all.find((p) => p.name === 'Fade LED copy')!;
    expect(copy.id).not.toBe('1');
    expect(copy.payload).toEqual({ marker: '1' });
    await click(byText('[role=menuitem]', 'Duplicate', await openMenu('Fade LED')));
    expect(names()).toContain('Fade LED copy 2');
  });

  it('deletes only after confirmation, naming the project, and Cancel keeps it', async () => {
    await seed([proj('1', 'Blink LED'), proj('2', 'Alarm')]);
    await render();
    await click(byText('[role=menuitem]', 'Delete', await openMenu('Blink LED')));
    const dlg = document.querySelector('[role=dialog]')!;
    expect(dlg.textContent).toContain('Delete \u201cBlink LED\u201d?');
    expect(document.activeElement?.textContent).toBe('Cancel');
    await click(byText('button', 'Cancel', dlg));
    expect((await (await initStorage()).projects.list())).toHaveLength(2);

    await click(byText('[role=menuitem]', 'Delete', await openMenu('Blink LED')));
    await click(byText('button', 'Delete project', document.querySelector('[role=dialog]')!));
    expect(names()).toEqual(['Alarm']);
    expect((await (await initStorage()).projects.list()).map((p) => p.id)).toEqual(['2']);
  });

  it('menus have accessible names and arrow-key navigation; cards link to the workspace', async () => {
    await seed([proj('1', 'Blink LED')]);
    await render();
    const trigger = q<HTMLButtonElement>('.u-pcard__menu')!;
    expect(trigger.getAttribute('aria-label')).toBe('Actions for Blink LED');
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
    const menu = await openMenu('Blink LED');
    const items = Array.from(menu.querySelectorAll('[role=menuitem]')).map((i) => i.textContent);
    // The Projects page registers .vlx Export when it loads (task 15.5), so the menu always offers it.
    expect(items).toEqual(['Open', 'Rename', 'Duplicate', 'Export', 'Delete']);
    expect(q<HTMLAnchorElement>('a.u-pcard__open')!.getAttribute('href')).toBe('/projects/1');
    await click(byText('[role=menuitem]', 'Open', menu));
    expect(where()).toBe('/projects/1');
  });

  it('shows Export, Import and templates only when something registered them', async () => {
    await seed([proj('1', 'Blink LED')]);
    const exported: string[] = [];
    const off = [
      registerProjectAction('export', (p) => { exported.push(p.id); }),
      registerProjectImporter({ accept: '.vlx', importFile: async () => {} }),
    ];
    await render();
    expect(byText('button', 'Import project', host)).toBeTruthy();
    await click(byText('[role=menuitem]', 'Export', await openMenu('Blink LED')));
    expect(exported).toEqual(['1']);
    off.forEach((f) => f());
    await act(async () => {});
    expect(byText('button', 'Import project', host)).toBeUndefined();
  });

  it('offers registered templates in the empty state', async () => {
    const off = registerProjectTemplates([
      { id: 't1', name: 'Blinking LED', board: 'arduino-uno', createPayload: () => ({ components: [{ id: 'led1' }], wires: [] }) },
    ]);
    await render();
    await click(byText('button', 'Blinking LED', host) ?? host.querySelector('.u-ptpl__card'));
    expect(where()).toMatch(/^\/projects\/.+/);
    const stored = (await (await initStorage()).projects.list())[0];
    expect(stored.name).toBe('Blinking LED');
    expect(stored.payload.components).toEqual([{ id: 'led1' }]);
    off();
  });

  it('shows an error card with Retry when the repository fails', async () => {
    const repos = await initStorage();
    const original = repos.projects.list;
    repos.projects.list = () => Promise.reject(new Error('disk gone'));
    await render();
    expect(host.querySelector('[role=alert]')!.textContent).toContain('disk gone');
    repos.projects.list = original;
    await click(byText('button', 'Retry', host));
    expect(host.textContent).toContain('No projects yet');
  });
});
