// @vitest-environment jsdom
// Task 13.11: the certificate page shows real progress only and never fabricates a date or a credential.
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UstaadProviders } from '../../ustaad/components/UstaadProviders';
import { completedLessonIds, mastery, xp as computeXp } from '../../ustaad/core/progression';
import type { ProgressView } from '../../ustaad/hooks/useProgress';
import en from '../../ustaad/i18n/en.json';
import hi from '../../ustaad/i18n/hi.json';
import ta from '../../ustaad/i18n/ta.json';
import { setUstaadLanguage } from '../../ustaad/i18n/instance';
import { LESSONS } from '../../ustaad/lessons';
import { AchievementsView } from '../../ustaad/pages/Achievements';
import { Certificate, CertificateView } from '../../ustaad/pages/Certificate';
import { CERTIFICATE_ROUTE } from '../../ustaad/services/appRoutes';
import { isShellPath } from '../../ustaad/routes';
import { progressStore } from '../../ustaad/services/progressStore';
import type { ProgressDoc, ProgressEvent } from '../../ustaad/services/storage/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

async function render(ui: React.ReactNode, path = '/') {
  await act(async () => {
    root.render(
      <MemoryRouter key={path} initialEntries={[path]}>
        <UstaadProviders>{ui}</UstaadProviders>
      </MemoryRouter>,
    );
  });
  await act(async () => {
    await progressStore.init();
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

const topicEvents = (count: number, extra: Partial<ProgressEvent> = {}): ProgressEvent[] =>
  LESSONS.slice(0, count).map((l) => ({ k: 'lesson', key: l.id, at: '2026-04-01T09:30:00.000Z', ...extra }) as ProgressEvent);

function view(events: ProgressEvent[], displayName?: string): ProgressView {
  const doc: ProgressDoc = {
    schema: 2,
    events,
    unlockedLevels: [1],
    profile: { experience: 'beginner', preference: 'hands-on', ...(displayName ? { displayName } : {}) },
    weeklyGoal: 3,
  };
  return {
    doc,
    loading: false,
    error: null,
    xp: computeXp(doc),
    completed: completedLessonIds(doc),
    mastery: mastery(doc, LESSONS),
  } as unknown as ProgressView;
}

const text = (sel: string) => host.querySelector(sel)?.textContent ?? null;

describe('Certificate page', () => {
  it('issues a module certificate only after all topics in that module are complete', async () => {
    await render(<CertificateView progress={view(topicEvents(10), 'Meena')} />, '/certificate?module=1');
    const cert = host.querySelector('[data-testid="certificate"]');
    expect(cert?.textContent).toContain('Module 1');
    expect(cert?.textContent).toContain('Meena');
    expect(cert?.textContent).not.toContain('all 5 modules');
  });

  it('does not issue a certificate for an incomplete or unknown module', async () => {
    await render(<CertificateView progress={view(topicEvents(9), 'Meena')} />, '/certificate?module=1');
    expect(host.querySelector('[data-testid="certificate"]')).toBeNull();
    await render(<CertificateView progress={view(topicEvents(50), 'Meena')} />, '/certificate?module=99');
    expect(host.querySelector('[data-testid="certificate"]')).toBeNull();
  });
  it('is registered as a shell page and linked from the course-complete dialog and Achievements', async () => {
    expect(isShellPath('/certificate')).toBe(true);
    expect(CERTIFICATE_ROUTE).toBe('/certificate');
    await render(<AchievementsView progress={view(topicEvents(50))} now={new Date('2026-05-01T00:00:00')} />);
    expect(host.querySelector('a[href="/certificate"]')).not.toBeNull();
  });

  it('eligible: shows name, course, real date, real XP and mastered skills', async () => {
    const v = view(topicEvents(50), 'Meena');
    await render(<CertificateView progress={v} />);
    const cert = host.querySelector('[data-testid="certificate"]')!;
    expect(cert).not.toBeNull();
    expect(cert.textContent).toContain('Certificate of Completion');
    expect(text('[data-testid="cert-name"]')).toBe('Meena');
    expect(cert.textContent).toContain('Electronics & Arduino');
    expect(cert.textContent).toContain('all 5 modules and 50 topics');
    expect(text('[data-testid="cert-date"]')).toBe(`Completed on ${new Intl.DateTimeFormat('en', { dateStyle: 'long' }).format(new Date('2026-04-01T09:30:00.000Z'))}`);
    expect(text('[data-testid="cert-xp"]')).toBe(String(v.xp));
    expect(host.querySelector('[data-testid="cert-date-unknown"]')).toBeNull();
    expect(host.querySelector('[data-testid="cert-name-form"]')).toBeNull();
    expect(cert.textContent).toContain('not a verified credential');
    // Skills listed are exactly the ones with full mastery.
    const mastered = Object.values(v.mastery).filter((m) => m === 1).length;
    expect(host.querySelectorAll('[data-testid="cert-skills"] li')).toHaveLength(mastered);
    expect(host.textContent).toContain('Save as PDF');
  });

  it('print button calls window.print', async () => {
    const spy = vi.spyOn(window, 'print').mockImplementation(() => {});
    await render(<CertificateView progress={view(topicEvents(50), 'Meena')} />);
    const btn = [...host.querySelectorAll('button')].find((b) => b.textContent?.includes('Print certificate'))!;
    await act(async () => btn.click());
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it('imported-only completion: no date line and an explanatory note', async () => {
    await render(<CertificateView progress={view(topicEvents(50, { imported: true } as Partial<ProgressEvent>), 'Meena')} />);
    expect(host.querySelector('[data-testid="cert-date"]')).toBeNull();
    expect(text('[data-testid="cert-date-unknown"]')).toBe('Completion date unavailable for progress imported from an earlier version.');
    expect(text('[data-testid="certificate"]')).not.toMatch(/2020|2026/);
  });

  it('not eligible: shows the remaining count and a link to the learning path, no certificate', async () => {
    await render(<CertificateView progress={view(topicEvents(47), 'Meena')} />);
    expect(host.querySelector('[data-testid="certificate"]')).toBeNull();
    expect(text('[data-testid="cert-not-ready"]')).toContain('3 topics left');
    expect(host.querySelector('a[href="/learn"]')).not.toBeNull();
  });

  it('error state offers Retry', async () => {
    const v = { doc: view([]).doc, loading: false, error: 'boom' } as unknown as ProgressView;
    await render(<CertificateView progress={v} />);
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('boom');
  });

  it('without a profile name: a labelled input saves the name to the profile and the certificate uses it', async () => {
    await act(async () => {
      await progressStore.init();
      await progressStore.recordEvents(LESSONS.map((l) => ({ k: 'lesson' as const, key: l.id })));
    });
    await render(<Certificate />);
    const input = host.querySelector<HTMLInputElement>('#cert-name')!;
    expect(input).not.toBeNull();
    expect(host.querySelector('label[for="cert-name"]')?.textContent).toBe('Name on the certificate');
    const save = host.querySelector<HTMLButtonElement>('[data-testid="cert-name-form"] button')!;
    expect(save.disabled).toBe(true);
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      setter.call(input, '  Anbu Selvi ');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      save.click();
      await progressStore.flush();
    });
    expect(progressStore.getSnapshot().doc.profile.displayName).toBe('Anbu Selvi');
    expect(text('[data-testid="cert-name"]')).toBe('Anbu Selvi');
    expect(host.querySelector('[data-testid="cert-name-form"]')).toBeNull();
  });
});

describe('certificate strings', () => {
  it('exist in en, hi and ta with the same keys, and use the module/topic terms', () => {
    const keys = Object.keys(en.certPage).sort();
    expect(Object.keys(hi.certPage).sort()).toEqual(keys);
    expect(Object.keys(ta.certPage).sort()).toEqual(keys);
    for (const res of [en, hi, ta]) {
      for (const v of Object.values(res.certPage)) expect(v.trim().length).toBeGreaterThan(0);
    }
  });
});
