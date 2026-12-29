// @vitest-environment jsdom
// Task 5.12: the roadmap and Learning Path page show real progress, exact unlock guidance and
// a highlighted recommended lesson.
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Roadmap } from '../../ustaad/components/Roadmap/Roadmap';
import { UstaadProviders } from '../../ustaad/components/UstaadProviders';
import { unlockRequirements } from '../../ustaad/core/progression';
import { useProgress } from '../../ustaad/hooks/useProgress';
import { ustaadI18n, setUstaadLanguage } from '../../ustaad/i18n/instance';
import { LESSONS } from '../../ustaad/lessons';
import { LearningPath } from '../../ustaad/pages/LearningPath';
import { isShellPath } from '../../ustaad/routes';
import { progressStore } from '../../ustaad/services/progressStore';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

function Compact() {
  return <Roadmap progress={useProgress()} variant="compact" />;
}

async function render(ui: React.ReactNode) {
  await act(async () => {
    root.render(
      <MemoryRouter>
        <UstaadProviders>{ui}</UstaadProviders>
      </MemoryRouter>,
    );
  });
  await act(async () => {
    await progressStore.init();
  });
}

async function complete(ids: string[]) {
  await act(async () => {
    await progressStore.recordEvents(ids.map((id) => ({ k: 'lesson' as const, key: id })));
  });
}

const levelEl = (n: number) => host.querySelector<HTMLElement>(`section[data-level="${n}"]`)!;
const guidance = (n: number) => levelEl(n).querySelector('.u-rm__lock-text')?.textContent ?? null;

beforeEach(async () => {
  localStorage.clear();
  await setUstaadLanguage('en-IN');
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe('Learning Path page', () => {
  it('registers /learn as a shell page', () => {
    expect(isShellPath('/learn')).toBe(true);
  });

  it('new learner: 50 topic cards in 5 modules, module 1 recommended, modules 2-5 locked with exact text', async () => {
    await render(<LearningPath />);
    expect(host.querySelectorAll('li[data-topic-id]')).toHaveLength(50);
    expect(host.querySelectorAll('section[data-level]')).toHaveLength(5);
    expect(host.querySelector('h1')?.textContent).toBe('Learning path');

    const rec = host.querySelectorAll('[data-recommended="true"]');
    expect(rec).toHaveLength(1);
    expect(rec[0].getAttribute('data-topic-id')).toBe('l1');
    expect(rec[0].textContent).toContain('Current');

    expect(levelEl(1).getAttribute('data-status')).toBe('current');
    expect(guidance(1)).toBeNull();
    expect(guidance(2)).toBe('Complete 9 more Module 1 topics and the Module 1 assessment (Topic 10)');
    expect(guidance(5)).toBe('Complete 9 more Module 4 topics and the Module 4 assessment (Topic 40)');
    for (const n of [2, 3, 4, 5]) expect(levelEl(n).getAttribute('data-status')).toBe('locked');
  });

  it('shows the guidance in the selected language', async () => {
    await setUstaadLanguage('ta-IN');
    await render(<LearningPath />);
    const expected = ustaadI18n.t('lesson.unlock.both', { count: 9, level: 1, num: 10, lng: 'ta-IN' });
    expect(guidance(2)).toContain(expected);
  });

  it('shows the current level, a next-level summary and a link to the full path', async () => {
    await render(<Compact />);
    expect(host.querySelectorAll('section[data-level]')).toHaveLength(2);
    expect(host.querySelectorAll('article.ulc')).toHaveLength(10);
    expect(levelEl(2).querySelector('article')).toBeNull();
    expect(guidance(2)).toBe('Complete 9 more Module 1 topics and the Module 1 assessment (Topic 10)');
    expect(host.querySelector('a[href="/learn"]')?.textContent).toContain('View full path');
  });

  // The progress store is a singleton shared by the file, so tests that add progress run last, in order.
  it('locked-level text matches unlockRequirements for real progress', async () => {
    await render(<LearningPath />);
    await complete(['l1', 'l2', 'l3']);
    const req = unlockRequirements(2, progressStore.getSnapshot().doc, LESSONS);
    expect(req.lessonsNeeded).toBe(6);
    expect(guidance(2)).toBe('Complete 6 more Module 1 topics and the Module 1 assessment (Topic 10)');
    expect(levelEl(2).querySelector('.u-rm__reqs')?.textContent).toContain('3 of 9 Module 1 topics');
    // Next lesson is l4, and it is the one highlighted.
    expect(host.querySelector('[data-recommended="true"]')?.getAttribute('data-topic-id')).toBe('l4');

    await complete(['l4', 'l5', 'l6', 'l7', 'l8', 'l9']);
    expect(guidance(2)).toBe('Complete the Module 1 assessment (Topic 10)');
    await complete(['l10']);
    expect(levelEl(2).getAttribute('data-status')).not.toBe('locked');
    expect(guidance(2)).toBeNull();
    expect(guidance(3)).toBe('Complete 9 more Module 2 topics and the Module 2 assessment (Topic 20)');
  });

  it('a finished level is marked completed and its collapse control reports state', async () => {
    await render(<LearningPath />);
    await complete(LESSONS.filter((l) => l.level === 1).map((l) => l.id));
    expect(levelEl(1).getAttribute('data-status')).toBe('completed');
    const toggle = levelEl(1).querySelector<HTMLButtonElement>('button[aria-expanded]')!;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    await act(async () => toggle.click());
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(levelEl(1).querySelector('.u-mc__body')?.hasAttribute('hidden')).toBe(false);
  });
});
