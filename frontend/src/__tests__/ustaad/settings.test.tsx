// @vitest-environment jsdom
// Task 15.8: every Settings section saves its choice, the import flow asks before replacing, and nothing is applied silently.
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { xp } from '../../ustaad/core/progression';
import { setUstaadLanguage } from '../../ustaad/i18n/instance';
import { Settings } from '../../ustaad/pages/Settings';
import { UstaadProviders } from '../../ustaad/components/UstaadProviders';
import { buildProgressFile, serializeProgressFile } from '../../ustaad/services/progressFile';
import { progressStore } from '../../ustaad/services/progressStore';
import { defaultProgressDoc } from '../../ustaad/services/storage/migrations';
import { loadPrefs, PREFS_KEY } from '../../ustaad/services/storage/prefs';
import type { ProgressDoc } from '../../ustaad/services/storage/types';
import { isShellPath } from '../../ustaad/routes';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const AT = '2026-03-04T10:00:00.000Z';
let host: HTMLDivElement;
let root: Root;

const docWithXp = (): ProgressDoc => ({
  ...defaultProgressDoc(),
  events: [
    { k: 'step', key: 'l1#0', at: AT, assisted: false },
    { k: 'lesson', key: 'l1', at: AT },
  ],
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
  });
}

const click = async (el: Element | null | undefined) => {
  if (!el) throw new Error('element not found');
  await act(async () => {
    (el as HTMLElement).click();
  });
};
const radio = (label: string) =>
  [...host.querySelectorAll<HTMLElement>('[role="radio"]')].find((r) => r.textContent?.trim() === label);
const setInput = async (el: HTMLInputElement | HTMLSelectElement, value: string, event: 'input' | 'change' = 'input') => {
  await act(async () => {
    const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event(event, { bubbles: true }));
  });
};
const byLabel = (text: string) => {
  const label = [...host.querySelectorAll('label')].find((l) => l.textContent?.includes(text));
  return label ? (host.querySelector(`#${label.getAttribute('for')}`) as HTMLInputElement | HTMLSelectElement | null) : null;
};
const dialog = () => document.body.querySelector('[role="dialog"]');

async function pickFile(testId: string, text: string, name = 'file.json') {
  const input = host.querySelector<HTMLInputElement>(`[data-testid="${testId}"]`)!;
  const file = new File([text], name, { type: 'application/json' });
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  await act(async () => {
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 20));
  });
}

beforeEach(async () => {
  localStorage.clear();
  delete document.documentElement.dataset.uMotion;
  await setUstaadLanguage('en-IN');
  await progressStore.init();
  await progressStore.replaceDoc(defaultProgressDoc());
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ ai_available: true }) })));
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

describe('Settings page', () => {
  it('is a shell page so the nav item appears, and shows every section', async () => {
    expect(isShellPath('/settings')).toBe(true);
    await mount();
    expect(host.querySelector('h1')?.textContent).toBe('Settings');
    const headings = [...host.querySelectorAll('h2')].map((h) => h.textContent?.trim());
    for (const h of ['Profile', 'Language', 'Appearance', 'Voice and narration', 'AI tutor', 'Guidance and workspace', 'Code editor', 'Accessibility', 'Keyboard shortcuts', 'Learning', 'Your data', 'About']) {
      expect(headings).toContain(h);
    }
    expect(host.querySelectorAll('nav[aria-label] a')).toHaveLength(12);
  });

  it('gives every input and group an accessible name', async () => {
    await mount();
    for (const el of host.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input:not([aria-hidden="true"]), select')) {
      const named = el.labels?.length || el.getAttribute('aria-label') || el.closest('fieldset');
      expect(named, el.outerHTML).toBeTruthy();
    }
    for (const g of host.querySelectorAll('[role="radiogroup"]')) expect(g.getAttribute('aria-label')).toBeTruthy();
  });

  it('saves the display name on blur and on Enter, and clears it when emptied', async () => {
    await mount();
    const input = byLabel('Display name') as HTMLInputElement;
    await setInput(input, '  Priya  ');
    await act(async () => {
      input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    });
    await progressStore.flush();
    expect(progressStore.getSnapshot().doc.profile.displayName).toBe('Priya');
    expect(host.textContent).toContain('Name saved');

    await setInput(input, 'Asha');
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(progressStore.getSnapshot().doc.profile.displayName).toBe('Asha');

    await setInput(input, '   ');
    await act(async () => {
      input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    });
    expect(progressStore.getSnapshot().doc.profile.displayName).toBeUndefined();
  });

  it('changes and saves the language', async () => {
    await mount();
    await click(radio('हिंदी'));
    expect(loadPrefs().lang).toBe('hi-IN');
    expect(document.documentElement.lang).toBe('hi');
    expect(host.querySelector('h1')?.textContent).toBe('सेटिंग्स');
  });

  it('sets the theme through Velxio\'s theme store', async () => {
    await mount();
    await click(radio('Light'));
    expect(localStorage.getItem('velxio-theme')).toBe('light');
    await click(radio('Match device'));
    expect(localStorage.getItem('velxio-theme')).toBe('system');
  });

  it('saves narration choices: auto, speed and voice', async () => {
    await mount();
    const auto = host.querySelector<HTMLInputElement>('input[role="switch"]')!;
    await click(auto);
    expect(loadPrefs().narration.auto).toBe(true);
    await click(radio('1.5×'));
    expect(loadPrefs().narration.speed).toBe(1.5);
    await click(host.querySelector('input[name="narration-provider"][value="browser"]'));
    expect(loadPrefs().narration.provider).toBe('browser');
    expect(loadPrefs().narration.auto).toBe(true);
  });

  it('saves wiring help and workspace defaults', async () => {
    await mount();
    await click(host.querySelector('input[name="wiring-difficulty"][value="practice"]'));
    expect(loadPrefs().wiringDifficulty).toBe('practice');
    const advanced = [...host.querySelectorAll<HTMLElement>('[role="radiogroup"][aria-label="Workspace for topics"] [role="radio"]')].find((r) => r.textContent === 'Advanced');
    await click(advanced);
    expect(loadPrefs().workspaceMode).toBe('advanced');
    const projectsBeginner = [...host.querySelectorAll<HTMLElement>('[role="radiogroup"][aria-label="Workspace for personal projects"] [role="radio"]')].find((r) => r.textContent === 'Beginner');
    await click(projectsBeginner);
    expect(loadPrefs().projectWorkspaceMode).toBe('beginner');
  });

  it('saves the editor font size within 12 to 20', async () => {
    await mount();
    const range = byLabel('Font size') as HTMLInputElement;
    expect(range.min).toBe('12');
    expect(range.max).toBe('20');
    await setInput(range, '17');
    expect(loadPrefs().editorFontSize).toBe(17);
  });

  it('applies reduced motion, larger text and the focus ring to the document and saves them', async () => {
    await mount();
    await click(radio('Always reduce'));
    expect(loadPrefs().reduceMotion).toBe('reduce');
    expect(document.documentElement.dataset.uMotion).toBe('reduce');

    await click(radio('130%'));
    expect(loadPrefs().textScale).toBe(130);
    expect(document.documentElement.dataset.uText).toBe('130');
    expect(document.documentElement.style.getPropertyValue('--u-text-scale')).toBe('1.3');

    const focus = [...host.querySelectorAll<HTMLInputElement>('input[role="switch"]')].find((s) => s.labels?.[0]?.textContent?.includes('High-contrast'))!;
    await click(focus);
    expect(loadPrefs().highContrastFocus).toBe(true);
    expect(document.documentElement.dataset.uFocus).toBe('high');
    await click(focus);
    expect(document.documentElement.dataset.uFocus).toBe('normal');
  });

  it('sets the weekly goal', async () => {
    await mount();
    await setInput(byLabel('Weekly goal') as HTMLSelectElement, '5', 'change');
    expect(progressStore.getSnapshot().doc.weeklyGoal).toBe(5);
  });

  it('lists the real shortcuts', async () => {
    await mount();
    const rows = [...host.querySelectorAll('.u-set__table--keys tbody tr')].map((r) => r.textContent ?? '');
    expect(rows.some((r) => r.includes('Ctrl') && r.includes('Z') && r.includes('Undo the last circuit change'))).toBe(true);
    expect(rows.some((r) => r.includes('Ctrl') && r.includes('Y') && r.includes('Shift'))).toBe(true);
    expect(rows.some((r) => r.includes('R') && r.includes('Rotate'))).toBe(true);
  });

  it('shows the AI tutor status and checks again', async () => {
    await mount();
    const button = [...host.querySelectorAll('button')].find((b) => b.textContent?.includes('Check again'))!;
    await click(button);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(host.querySelector('[data-testid="ai-status"]')?.textContent).toBeTruthy();
  });

  it('links to replay onboarding and to the licences', async () => {
    await mount();
    const hrefs = [...host.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('/onboarding?replay=1');
    expect(hrefs).toContain('/about#licences');
  });

  it('reports the storage mode', async () => {
    await mount();
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });
    const info = host.querySelector('[data-testid="storage-info"]');
    expect(info?.textContent).toContain('Temporary memory only');
  });
});

describe('Settings data: import and restore', () => {
  it('asks before replacing: nothing changes until Replace is pressed', async () => {
    await mount();
    const incoming = docWithXp();
    await pickFile('import-progress-input', serializeProgressFile(buildProgressFile(incoming)), 'mine.json');

    expect(dialog()).not.toBeNull();
    expect(dialog()!.textContent).toContain('mine.json');
    const cells = [...dialog()!.querySelectorAll('[data-testid="import-compare"] tbody tr')].map((r) => r.textContent);
    expect(cells[1]).toBe(`XP0${xp(incoming)}`);
    expect(progressStore.getSnapshot().doc.events).toHaveLength(0);

    const cancel = [...dialog()!.querySelectorAll('button')].find((b) => b.textContent === 'Cancel');
    await click(cancel);
    expect(dialog()).toBeNull();
    expect(progressStore.getSnapshot().doc.events).toHaveLength(0);

    await pickFile('import-progress-input', serializeProgressFile(buildProgressFile(incoming)));
    const replace = [...dialog()!.querySelectorAll('button')].find((b) => b.textContent === 'Replace progress');
    await click(replace);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(progressStore.getSnapshot().doc.events).toHaveLength(2);
    expect(dialog()).toBeNull();
  });

  it('warns when the file has less progress than the current progress, and keeps a copy first', async () => {
    await progressStore.replaceDoc(docWithXp());
    await mount();
    await pickFile('import-progress-input', serializeProgressFile(buildProgressFile(defaultProgressDoc())));
    expect(dialog()!.querySelector('[role="alert"]')?.textContent).toContain('less progress');
    const replace = [...dialog()!.querySelectorAll('button')].find((b) => b.textContent === 'Replace progress');
    await click(replace);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(progressStore.getSnapshot().doc.events).toHaveLength(0);
    const { initStorage } = await import('../../ustaad/services/storage/db');
    const repos = await initStorage();
    const keys = await repos.progress.listBackupKeys();
    const key = keys.filter((k) => k.startsWith('import-')).sort().pop();
    expect(key).toBeDefined();
    const saved = (await repos.progress.getBackup(key!)) as ProgressDoc;
    expect(saved.events).toHaveLength(2);
  });

  it.each([
    ['not JSON', 'hello'],
    ['the wrong kind of file', '{"app":"other"}'],
    ['a damaged progress file', '{"app":"ustaad","kind":"progress","schema":2,"data":{"events":5}}'],
  ])('shows an error and changes nothing for %s', async (_n, text) => {
    await progressStore.replaceDoc(docWithXp());
    const before = localStorage.getItem(PREFS_KEY);
    await mount();
    await pickFile('import-progress-input', text);
    expect(dialog()).toBeNull();
    expect(progressStore.getSnapshot().doc.events).toHaveLength(2);
    expect(localStorage.getItem(PREFS_KEY)).toBe(before);
  });

  it('offers the raw-data download only when there is something to recover', async () => {
    await mount();
    expect(host.textContent).toContain('No problems were found with your saved data.');
  });
});

describe('Settings data: erase', () => {
  it('keeps the confirm button disabled until the word is typed', async () => {
    await mount();
    const open = [...host.querySelectorAll('button')].find((b) => b.textContent?.includes('Erase all Ustaad data'))!;
    await click(open);
    const confirm = [...dialog()!.querySelectorAll('button')].find((b) => b.textContent === 'Erase everything') as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    const input = dialog()!.querySelector('input') as HTMLInputElement;
    await setInput(input, 'erase');
    expect(confirm.disabled).toBe(false);
    await setInput(input, 'eras');
    expect(confirm.disabled).toBe(true);
    const cancel = [...dialog()!.querySelectorAll('button')].find((b) => b.textContent === 'Cancel');
    await click(cancel);
    expect(progressStore.getSnapshot().doc).toBeDefined();
  });
});
