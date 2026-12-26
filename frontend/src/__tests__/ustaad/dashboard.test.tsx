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

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const text = () => host.textContent ?? '';
const tiles = () => [...host.querySelectorAll('.u-stat')].map((n) => n.textContent ?? '');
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
    const t = tiles();
    expect(t).toHaveLength(5);
    expect(t[0]).toMatch(/^0Total XP/);
    expect(t[1]).toContain('0/ 50');
    expect(t[2]).toMatch(/^0Day streak/);
    expect(t[3]).toContain('0/ 10');
    expect(t[4]).toContain('0%');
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
    const t = tiles();
    expect(t[0]).toMatch(new RegExp(`^${5 * l1.steps.length + 20}Total XP`));
    expect(t[1]).toContain('1/ 50');
    expect(t[2]).toMatch(/^1Day streak/);
    expect(t[4]).toContain('2%');
    expect(text()).not.toContain('You have not started yet');
    expect(text()).toContain('Topic 2');
    expect(cta()?.getAttribute('href')).toBe('/learn/l2');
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
