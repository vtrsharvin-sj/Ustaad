// @vitest-environment jsdom
// Task 5.10: the dashboard shows only real progress, with loading, error and empty states.
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Dashboard, DashboardView } from '../../ustaad/pages/Dashboard';
import { UstaadProviders } from '../../ustaad/components/UstaadProviders';
import { useProgress } from '../../ustaad/hooks/useProgress';
import { setUstaadLanguage } from '../../ustaad/i18n/instance';
import { getLesson } from '../../ustaad/lessons';
import { progressStore } from '../../ustaad/services/progressStore';
import { updatePrefs } from '../../ustaad/services/storage/prefs';
import { defaultProgressDoc } from '../../ustaad/services/storage/migrations';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const text = () => host.textContent ?? '';
const tile = (label: string) =>
  [...host.querySelectorAll('.u-stat')].map((n) => n.textContent ?? '').find((x) => x.includes(label)) ?? '';
const cta = () => host.querySelector<HTMLAnchorElement>('.u-hero__go');

async function render(ui: React.ReactNode) {
  await act(async () => {
    root.render(
      <MemoryRouter>
        <UstaadProviders>{ui}</UstaadProviders>
      </MemoryRouter>,
    );
  });
}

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

describe('Dashboard', () => {
  it('new learner: real zeros, the start prompt and a Start Topic 1 link', async () => {
    await render(<Dashboard />);
    await act(async () => {
      await progressStore.init();
    });
    expect(host.querySelectorAll('.u-stat')).toHaveLength(5);
    expect(tile('Total XP')).toMatch(/Total XP0/);
    expect(tile('Topics completed')).toContain('0/ 50');
    expect(tile('Day streak')).toMatch(/Day streak0/);
    expect(tile('Skills mastered')).toContain('0/ 10');
    expect(tile('Course progress')).toContain('0%');
    expect(text()).toContain('You have not started yet');
    expect(text()).toContain('Good');
    expect(text()).toContain('Learner');
    expect(cta()?.textContent).toContain('Start Topic 1');
    expect(cta()?.getAttribute('href')).toBe('/learn/l1');
  });

  it('populated progress: numbers come from the document and Continue targets the next lesson', async () => {
    const l1 = getLesson('l1')!;
    await render(<Dashboard />);
    await act(async () => {
      await progressStore.init();
      await progressStore.recordEvents([
        ...l1.steps.map((_, i) => ({ k: 'step' as const, key: `l1#${i}`, assisted: false })),
        { k: 'lesson', key: 'l1' },
      ]);
    });
    expect(tile('Total XP')).toMatch(new RegExp(`Total XP${5 * l1.steps.length + 20}`));
    expect(tile('Topics completed')).toContain('1/ 50');
    expect(tile('Day streak')).toMatch(/Day streak1/);
    expect(tile('Course progress')).toContain('2%');
    expect(text()).not.toContain('You have not started yet');
    expect(text()).toContain('Topic 2');
    expect(cta()?.getAttribute('href')).toBe('/learn/l2');
  });

  it('shows the course name, current module with 9 topics + assessment, and the other four modules', async () => {
    await render(<Dashboard />);
    await act(async () => {
      await progressStore.init();
    });
    expect(host.querySelector('h1')?.textContent).toBe('Electronics & Arduino');
    expect(text()).toContain('Module 1 · First Circuit');
    const rows = [...host.querySelectorAll('.u-cm__row')];
    expect(rows).toHaveLength(10);
    expect(host.querySelectorAll('.u-cm__assess .u-cm__row--assessment')).toHaveLength(1);
    const target = cta()?.getAttribute('href')?.split('?')[0].replace('/learn/', '');
    expect(host.querySelector('.u-cm__row--current')?.getAttribute('data-lesson-id')).toBe(target);
    // Module 2 is locked for a new learner: it names the real condition and is not a link.
    const m2 = host.querySelector('.u-am__tile[data-module="2"]')!;
    expect(m2.tagName).not.toBe('A');
    expect(m2.textContent).toContain('Module 1 topics');
    expect(host.querySelectorAll('.u-am__tile')).toHaveLength(4);
    // Section order: continue, current module, other modules, progress, projects, XP.
    const order = ['.u-hero', '.u-cm', '.u-am', '.u-sum', '.u-recent', '.u-xps'].map((sel) => host.querySelector(sel));
    order.forEach((el) => expect(el).toBeTruthy());
    for (let i = 1; i < order.length; i++) {
      expect(order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it('active topic shows Resume and its step in the hero', async () => {
    await render(<Dashboard />);
    await act(async () => {
      await progressStore.init();
      await progressStore.recordEvents([{ k: 'step', key: 'l2#0', assisted: false }]);
      updatePrefs({ lastLesson: { id: 'l2', step: 1 } });
    });
    expect(host.querySelector('.u-hero__resume')?.textContent).toMatch(/Resume at step \d+ of \d+/);
    expect(cta()?.textContent).toContain('Continue learning');
  });

  it('a learner who opened a topic but finished no step is resuming, not "not started yet"', async () => {
    await progressStore.replaceDoc(defaultProgressDoc()); // the store is shared with the tests above
    await render(<Dashboard />);
    await act(async () => {
      await progressStore.init();
      updatePrefs({ lastLesson: { id: 'l1', step: 0 } });
    });
    expect(progressStore.getSnapshot().doc.events).toHaveLength(0);
    expect(host.querySelector('.u-hero__resume')?.textContent).toMatch(/Resume at step 1 of 4/);
    expect(text()).not.toContain('You have not started yet');
    expect(cta()?.getAttribute('href')).toContain('/learn/l1');
  });
  it('shows a loading skeleton, not zeros, while progress loads', async () => {
    function Loading() {
      return <DashboardView progress={{ ...useProgress(), loading: true }} />;
    }
    await render(<Loading />);
    expect(host.querySelector('[aria-busy=true]')).toBeTruthy();
    expect(host.querySelector('.u-stat__value')).toBeNull();
  });

  it('store error: ErrorCard with Retry', async () => {
    function Failing() {
      return <DashboardView progress={{ ...useProgress(), loading: false, error: 'disk full' }} />;
    }
    await render(<Failing />);
    expect(host.querySelector('[role=alert]')).toBeTruthy();
    expect(text()).toContain('disk full');
    expect([...host.querySelectorAll('button')].some((b) => b.textContent === 'Retry')).toBe(true);
  });

  it('renders Tamil greeting text', async () => {
    await setUstaadLanguage('ta-IN');
    await render(<Dashboard />);
    await act(async () => {
      await progressStore.init();
    });
    expect(text()).toContain('கற்பவர்');
  });
});
