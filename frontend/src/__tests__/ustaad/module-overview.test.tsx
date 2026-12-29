// @vitest-environment jsdom
// Task 19.6: module cards and topic lists in the Learning Path.
import * as fc from 'fast-check';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Roadmap } from '../../ustaad/components/Roadmap/Roadmap';
import { UstaadProviders } from '../../ustaad/components/UstaadProviders';
import { isLevelUnlocked, lessonState } from '../../ustaad/core/progression';
import { useProgress } from '../../ustaad/hooks/useProgress';
import { setUstaadLanguage } from '../../ustaad/i18n/instance';
import { LESSONS } from '../../ustaad/lessons';
import { progressStore } from '../../ustaad/services/progressStore';
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
function Full() {
  return <Roadmap progress={useProgress()} variant="full" />;
}
async function render() {
  await act(async () => {
    root.render(<MemoryRouter><UstaadProviders><Full /></UstaadProviders></MemoryRouter>);
  });
  await act(async () => { await progressStore.init(); });
}
async function complete(ids: string[]) {
  await act(async () => { await progressStore.recordEvents(ids.map((id) => ({ k: 'lesson' as const, key: id }))); });
}
const mod = (n: number) => host.querySelector<HTMLElement>(`section[data-level="${n}"]`)!;
const row = (id: string) => host.querySelector<HTMLElement>(`li[data-topic-id="${id}"]`)!;

beforeEach(async () => {
  localStorage.clear();
  await setUstaadLanguage('en-IN');
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

describe('module overview', () => {
  it('shows number, title, build line, skills, counts, duration, completion and a Start action', async () => {
    await render();
    const m1 = mod(1);
    expect(m1.textContent).toContain('Module 1');
    expect(m1.querySelector('h2')?.textContent).toBe('First Circuit');
    expect(m1.querySelector('.u-mc__build')?.textContent).toContain('You will build');
    expect(m1.querySelectorAll('.u-mc__skills li').length).toBeGreaterThan(0);
    expect(m1.querySelector('.u-mc__facts')?.textContent).toContain('10 topics');
    expect(m1.querySelector('.u-mc__facts')?.textContent).toMatch(/~\d+ min/);
    expect(m1.querySelector('.u-mc__facts')?.textContent).toContain('0% complete');
    expect(m1.querySelector('svg')).not.toBeNull();
    const cta = m1.querySelector<HTMLAnchorElement>('a.u-mc__cta')!;
    expect(cta.getAttribute('href')).toBe('/learn/l1?step=0');
    expect(cta.textContent).toContain('Start module');
    expect(m1.querySelector('.u-mc__review')).toBeNull();
    expect(m1.getAttribute('data-status')).toBe('current');
    expect(m1.querySelector('.u-mc__toggle')?.getAttribute('aria-expanded')).toBe('true');
    expect(mod(2).querySelector('.u-mc__toggle')?.getAttribute('aria-expanded')).toBe('false');
  });

  it('locked module: exact unlock conditions, no action, assessment not started', async () => {
    await render();
    const m2 = mod(2);
    expect(m2.getAttribute('data-status')).toBe('locked');
    expect(m2.querySelector('a.u-mc__cta')).toBeNull();
    expect(m2.querySelector('.u-rm__lock-text')?.textContent).toBe('Complete 9 more Module 1 topics and the Module 1 assessment (Topic 10)');
    expect(m2.getAttribute('data-assessment')).toBe('notStarted');
  });

  it('toggle expands the topic list and reports aria-expanded', async () => {
    await render();
    const btn = mod(2).querySelector<HTMLButtonElement>('button.u-mc__toggle')!;
    await act(async () => btn.click());
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    expect(mod(2).querySelector('.u-mc__body')?.hasAttribute('hidden')).toBe(false);
  });

  // Tests that add progress run last: the progress store is shared by the file.
  it('in progress: topic states, Continue action, assessment available then passed', async () => {
    await render();
    await complete(['l1', 'l2', 'l3']);
    const m1 = mod(1);
    expect(row('l1').getAttribute('data-status')).toBe('completed');
    expect(row('l4').getAttribute('data-status')).toBe('current');
    expect(m1.querySelector('.u-mc__review')?.textContent).toContain('Quick review');
    expect(mod(2).querySelector('.u-mc__review')).toBeNull();
    expect(row('l5').getAttribute('data-status')).toBe('locked');
    expect(m1.querySelector('.u-mc__facts')?.textContent).toContain('30% complete');
    expect(m1.querySelector('a.u-mc__cta')?.textContent).toContain('Continue module');
    expect(m1.getAttribute('data-assessment')).toBe('notStarted');
    expect(row('l10').textContent).toContain('Module assessment');
    await complete(['l4', 'l5', 'l6', 'l7', 'l8', 'l9']);
    expect(m1.getAttribute('data-assessment')).toBe('available');
    await complete(['l10']);
    expect(m1.getAttribute('data-assessment')).toBe('passed');
    expect(mod(2).getAttribute('data-status')).not.toBe('locked');
  });

  it('completed module offers Review', async () => {
    await render();
    await complete(LESSONS.filter((l) => l.level === 1).map((l) => l.id));
    expect(mod(1).getAttribute('data-status')).toBe('completed');
    expect(mod(1).querySelector('a.u-mc__cta')?.textContent).toContain('Review module');
    expect(mod(1).querySelector('.u-mc__facts')?.textContent).toContain('100% complete');
  });
});

describe('topic links follow the progression rules', () => {
  it('every unlocked topic links to /learn/<id>; locked topics never link (generated progress)', async () => {
    const ids = LESSONS.map((l) => l.id);
    const arb = fc.uniqueArray(fc.constantFrom(...ids), { minLength: 5, maxLength: 45 });
    const sets: string[][] = await fc.sample(arb, { numRuns: 6, seed: 7 });
    for (const done of sets) {
      localStorage.clear();
      await act(async () => { await progressStore.recordEvents(done.map((id) => ({ k: 'lesson' as const, key: id }))); });
      await render();
      const doc = progressStore.getSnapshot().doc;
      for (const l of LESSONS) {
        const r = row(l.id);
        const locked = lessonState(l, doc, LESSONS, undefined, {}) === 'locked';
        expect(r.getAttribute('data-status') === 'locked').toBe(locked);
        const a = r.querySelector('a');
        if (locked) expect(a).toBeNull();
        else expect(a?.getAttribute('href')).toMatch(new RegExp(`^/learn/${l.id}\\?step=\\d+$`));
      }
      for (const n of [1, 2, 3, 4, 5]) {
        const unlocked = isLevelUnlocked(n, doc, LESSONS, {});
        expect(mod(n).getAttribute('data-status') === 'locked').toBe(!unlocked);
      }
    }
  });
});


