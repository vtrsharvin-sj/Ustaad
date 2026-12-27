// @vitest-environment jsdom
// Task 11.14: the consolidated "AI tutor unavailable" notice, and the rules that keep AI failures from stacking
// notices or firing more automatic AI calls.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiStatus } from '../../ustaad/components/Tutor/AiStatus';
import { aiNoticeVariant } from '../../ustaad/services/aiStatus';
import { UstaadI18nProvider } from '../../ustaad/i18n/UstaadI18nProvider';
import { setUstaadLanguage } from '../../ustaad/i18n/instance';
import {
  getAiStatus,
  markAvailable,
  markOffline,
  markRateLimited,
  markUnavailable,
  mayAutoCallAi,
  noteAiFailure,
  resetAiStatusForTests,
  type AiStatus as AiStatusValue,
} from '../../ustaad/services/aiStatusStore';
import { notifications } from '../../ustaad/services/notifications';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

async function render(status: AiStatusValue, onCheck: () => Promise<void> = async () => {}) {
  await act(async () => { root.render(<UstaadI18nProvider><AiStatus status={status} onCheck={onCheck} /></UstaadI18nProvider>); });
}
const notice = () => host.querySelector('[data-testid="ai-status-notice"]');

beforeEach(async () => {
  resetAiStatusForTests();
  notifications.dismissAll();
  await setUstaadLanguage('en-IN');
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe('AiStatus notice', () => {
  it('renders nothing while the AI is available or not yet known', async () => {
    await render({ state: 'available' });
    expect(notice()).toBeNull();
    await render({ state: 'unknown' });
    expect(notice()).toBeNull();
  });

  it.each([
    [{ state: 'unavailable', reason: 'insufficient_credits' } as const, 'credits', 'usage limit'],
    [{ state: 'unavailable', reason: 'upstream_error' } as const, 'unreachable', 'Could not reach'],
    [{ state: 'unavailable', reason: 'not_configured' } as const, 'notConfigured', 'not configured'],
    [{ state: 'offline' } as const, 'offline', 'no internet'],
  ])('%o shows the %s copy with the reassurance', async (status, variant, phrase) => {
    await render(status);
    const n = notice()!;
    expect(n.getAttribute('data-variant')).toBe(variant);
    expect(n.getAttribute('role')).toBe('status');
    expect(n.textContent).toContain(phrase);
    expect(n.textContent).toContain('Topics, circuit checks, hints and quizzes still work.');
  });

  it('counts down a rate limit from retryAfter', async () => {
    vi.useFakeTimers();
    const until = Date.now() + 12_000;
    await render({ state: 'unavailable', reason: 'rate_limited', until });
    expect(notice()!.getAttribute('data-variant')).toBe('rateLimited');
    expect(notice()!.textContent).toContain('12 s');
    await act(async () => { vi.advanceTimersByTime(5_000); });
    expect(notice()!.textContent).toContain('7 s');
  });

  it('"Check again" re-runs the health check and shows progress while it runs', async () => {
    let done!: () => void;
    const onCheck = vi.fn(() => new Promise<void>((r) => { done = r; }));
    await render({ state: 'unavailable', reason: 'insufficient_credits' }, onCheck);
    const btn = host.querySelector('[data-testid="ai-check-again"]') as HTMLButtonElement;
    expect(btn.textContent).toContain('Check again');
    await act(async () => { btn.click(); });
    expect(onCheck).toHaveBeenCalledTimes(1);
    expect(btn.disabled).toBe(true);
    expect(btn.textContent).toContain('Checking');
    await act(async () => { done(); });
    expect(btn.disabled).toBe(false);
  });

  it('is localised (Tamil)', async () => {
    const TA_OFFLINE = 'ஆஃப்லைனில்';
    await setUstaadLanguage('ta-IN');
    await render({ state: 'offline' });
    expect(notice()!.textContent).toContain(TA_OFFLINE);
  });
});

describe('AI status rules', () => {
  it('maps reasons to variants', () => {
    expect(aiNoticeVariant({ state: 'unavailable', reason: 'auth' })).toBe('auth');
    expect(aiNoticeVariant({ state: 'unavailable', reason: 'too_many_requests' })).toBe('rateLimited');
    expect(aiNoticeVariant({ state: 'unavailable', reason: 'network' })).toBe('unreachable');
  });

  it('a rate limit clears itself when the wait is over', () => {
    vi.useFakeTimers();
    markRateLimited(3);
    expect(getAiStatus()).toMatchObject({ state: 'unavailable', reason: 'rate_limited' });
    vi.advanceTimersByTime(3_000);
    expect(getAiStatus().state).toBe('unknown');
  });

  it('automatic AI calls stop after two failures in a row, and resume after a success', () => {
    expect(mayAutoCallAi()).toBe(true);
    noteAiFailure();
    expect(mayAutoCallAi()).toBe(true);
    noteAiFailure();
    expect(mayAutoCallAi()).toBe(false);
    markAvailable();
    expect(mayAutoCallAi()).toBe(true);
    markOffline();
    expect(mayAutoCallAi()).toBe(false);
  });

  it('no voice toast is stacked on top of the AI status card', () => {
    markUnavailable('insufficient_credits');
    notifications.voiceUnavailable();
    expect(notifications.getSnapshot().visible).toHaveLength(0);
    markAvailable();
    notifications.voiceUnavailable();
    notifications.voiceUnavailable();
    expect(notifications.getSnapshot().visible).toHaveLength(1);
  });
});
