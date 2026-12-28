// @vitest-environment jsdom
// Task 15.8, beyond settings.test.tsx: the page is complete in Hindi and Tamil, a progress export imports back
// unchanged, a backup restore adds projects and topic work without deleting anything and keeps a copy first,
// a damaged backup is refused, and Erase really removes the data.
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UstaadProviders } from '../../ustaad/components/UstaadProviders';
import { setUstaadLanguage } from '../../ustaad/i18n/instance';
import { Settings } from '../../ustaad/pages/Settings';
import { buildBackup } from '../../ustaad/services/backupFile';
import * as dataTools from '../../ustaad/services/dataTools';
import { parseProgressFile } from '../../ustaad/services/progressFile';
import { progressStore } from '../../ustaad/services/progressStore';
import { initStorage } from '../../ustaad/services/storage/db';
import { defaultProgressDoc } from '../../ustaad/services/storage/migrations';
import { PREFS_KEY } from '../../ustaad/services/storage/prefs';
import type { ProgressDoc, ProjectDoc } from '../../ustaad/services/storage/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const AT = '2026-03-04T10:00:00.000Z';
let host: HTMLDivElement;
let root: Root;

const docWith = (lessons: string[]): ProgressDoc => ({
  ...defaultProgressDoc(),
  events: lessons.flatMap((l) => [
    { k: 'step' as const, key: `${l}#0` as const, at: AT, assisted: false },
    { k: 'lesson' as const, key: l, at: AT },
  ]),
});
const project = (id: string, name: string): ProjectDoc => ({
  id, name, board: 'arduino-uno', createdAt: AT, updatedAt: AT,
  payload: { files: {}, components: [], wires: [], boards: [] },
});

async function mount() {
  await act(async () => {
    root.render(
      <MemoryRouter>
        <UstaadProviders>
          <Settings />
        </UstaadProviders>
      </MemoryRouter>,
    );
  });
  await act(async () => {
    await progressStore.init();
    await new Promise((r) => setTimeout(r, 30));
  });
}
const settle = () => act(async () => new Promise((r) => setTimeout(r, 30)));
const click = async (el: Element | null | undefined) => {
  if (!el) throw new Error('element not found');
  await act(async () => (el as HTMLElement).click());
};
const button = (scope: ParentNode, text: string) => [...scope.querySelectorAll('button')].find((b) => b.textContent?.trim() === text);
const dialog = () => document.body.querySelector('[role="dialog"]');
async function pickFile(testId: string, text: string, name = 'file.json') {
  const input = host.querySelector<HTMLInputElement>(`[data-testid="${testId}"]`)!;
  Object.defineProperty(input, 'files', { value: [new File([text], name, { type: 'application/json' })], configurable: true });
  await act(async () => {
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 20));
  });
}

beforeEach(async () => {
  localStorage.clear();
  await setUstaadLanguage('en-IN');
  await progressStore.replaceDoc(defaultProgressDoc());
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(async () => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  await setUstaadLanguage('en-IN');
});

describe('Settings in Hindi and Tamil', () => {
  it.each([
    ['hi-IN', 'सेटिंग्स'],
    ['ta-IN', 'அமைப்புகள்'],
  ] as const)('%s: every section is translated and no raw key is shown', async (lang, nav) => {
    await setUstaadLanguage(lang);
    await mount();
    const text = host.textContent ?? '';
    expect(text).not.toMatch(/\b(settings|wiringMode|narration|language|developer|common)\.[a-zA-Z]/);
    expect(document.title).toContain(nav);
    // Section headings are not the English ones.
    const headings = [...host.querySelectorAll('h2')].map((h) => h.textContent?.trim());
    expect(headings.length).toBeGreaterThanOrEqual(12);
    for (const h of headings) expect(h).not.toMatch(/^(Profile|Language|Appearance|Voice|Your data)$/);
  });
});

describe('Settings data: export and restore', () => {
  it('exports a progress file that imports back unchanged', async () => {
    await progressStore.replaceDoc(docWith(['l1', 'l2']));
    const saved: { name: string; text: string }[] = [];
    vi.spyOn(dataTools, 'downloadTextFile').mockImplementation((name, text) => {
      saved.push({ name, text });
      return true;
    });
    await mount();
    await click(button(host, 'Export progress'));
    expect(saved).toHaveLength(1);
    expect(saved[0].name).toMatch(/^ustaad-progress-\d{4}-\d{2}-\d{2}\.json$/);
    const parsed = parseProgressFile(saved[0].text);
    expect(parsed.ok && parsed.file.data.events).toEqual(progressStore.getSnapshot().doc.events);
  });

  it('restoring a backup asks first, then adds its projects and keeps a copy of the current data', async () => {
    const repos = await initStorage();
    await repos.projects.put(project('mine', 'Already here'));
    const other = { ...repos };
    const backupDoc = docWith(['l1', 'l2', 'l3']);
    const file = await buildBackup(
      { ...other, projects: { ...repos.projects, list: async () => [project('from-backup', 'Doorbell')] } },
      backupDoc,
    );
    await mount();
    await pickFile('restore-backup-input', JSON.stringify(file), 'backup.json');
    expect(dialog()?.textContent).toContain('backup.json');
    expect(await repos.projects.get('from-backup')).toBeUndefined();

    const confirm = [...dialog()!.querySelectorAll('button')].find((b) => b.textContent !== 'Cancel' && !b.disabled && b.closest('[role="dialog"]') && b.className.includes('uc-btn--primary'));
    await click(confirm);
    await settle();
    expect(dialog()).toBeNull();
    expect((await repos.projects.list()).map((p) => p.id).sort()).toEqual(['from-backup', 'mine']);
    expect(progressStore.getSnapshot().doc.events).toEqual(backupDoc.events);
    expect((await repos.progress.listBackupKeys()).some((k) => k.startsWith('restore-'))).toBe(true);
  });

  it('refuses a damaged backup and changes nothing', async () => {
    const repos = await initStorage();
    await progressStore.replaceDoc(docWith(['l1']));
    const before = (await repos.projects.list()).length;
    await mount();
    await pickFile('restore-backup-input', '{"app":"ustaad","kind":"ustaad-backup","schema":1,"progress":{},"projects":"x"}');
    expect(dialog()).toBeNull();
    expect(document.body.textContent).toMatch(/damaged|incomplete|could not/i);
    expect((await repos.projects.list()).length).toBe(before);
    expect(progressStore.getSnapshot().doc.events).toHaveLength(2);
  });
});

describe('Settings data: erase', () => {
  it('removes progress, projects and preferences once the word is typed', async () => {
    const repos = await initStorage();
    await repos.projects.put(project('p1', 'Blink'));
    await progressStore.replaceDoc(docWith(['l1']));
    localStorage.setItem(PREFS_KEY, JSON.stringify({ lang: 'hi-IN' }));
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign });
    await mount();
    await click([...host.querySelectorAll('button')].find((b) => b.textContent?.includes('Erase all Ustaad data')));
    const input = dialog()!.querySelector('input') as HTMLInputElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'ERASE');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await click(button(dialog()!, 'Erase everything'));
    await settle();
    expect(await repos.projects.list()).toHaveLength(0);
    expect(progressStore.getSnapshot().doc.events).toHaveLength(0);
    expect(localStorage.getItem(PREFS_KEY)).toBeNull();
    expect(assign).toHaveBeenCalledWith('/');
    vi.unstubAllGlobals();
  });
});
