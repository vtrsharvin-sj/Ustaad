// @vitest-environment jsdom
// Task 11.13: the microphone button and its status panel. Real recorder, fake devices.
// Validates: Requirements 14.8, 23.1, 23.3, 23.5
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { MicButton, MicPanel } from '../../ustaad/components/Tutor/MicButton';
import { useVoiceInput } from '../../ustaad/hooks/useVoiceInput';
import { UstaadI18nProvider } from '../../ustaad/i18n/UstaadI18nProvider';
import { setUstaadLanguage } from '../../ustaad/i18n/instance';
import { AiError } from '../../ustaad/services/api';
import type { RecorderDeps, RecorderMedia } from '../../ustaad/services/recorder';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../../ustaad/services/api', async (orig) => {
  const real = await orig<typeof import('../../ustaad/services/api')>();
  return { ...real, stt: vi.fn() };
});
import * as api from '../../ustaad/services/api';
const stt = vi.mocked(api.stt);

class FakeMedia implements RecorderMedia {
  state: 'inactive' | 'recording' | 'paused' = 'inactive';
  mimeType = 'audio/webm';
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  start() { this.state = 'recording'; this.ondataavailable?.({ data: new Blob(['x'.repeat(3000)]) }); }
  stop() { this.state = 'inactive'; queueMicrotask(() => this.onstop?.()); }
}

let host: HTMLDivElement;
let root: Root;
let t = 0;
let tracks: { stop: ReturnType<typeof vi.fn> }[];
let gum: ReturnType<typeof vi.fn>;
const transcripts: string[] = [];
let controller: AbortController;

function deps(): RecorderDeps {
  return {
    getUserMedia: gum as unknown as RecorderDeps['getUserMedia'],
    createRecorder: () => new FakeMedia(),
    isTypeSupported: () => true,
    now: () => t,
  };
}
function Harness({ disabled = false }: { disabled?: boolean }) {
  const voice = useVoiceInput({ lang: 'en-IN', getSignal: () => controller.signal, onTranscript: (x) => transcripts.push(x), deps: deps() });
  return <UstaadI18nProvider><MicPanel voice={voice} /><MicButton voice={voice} disabled={disabled} /></UstaadI18nProvider>;
}

const flush = () => act(async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); });
const q = (s: string) => host.querySelector(s) as HTMLElement | null;
const mic = () => q('[data-testid="mic"]') as HTMLButtonElement;
const key = async (el: HTMLElement, k: string) => {
  await act(async () => { el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); });
  await flush();
};

beforeEach(async () => {
  vi.useFakeTimers();
  t = 0;
  transcripts.length = 0;
  controller = new AbortController();
  tracks = [{ stop: vi.fn() }];
  gum = vi.fn(async () => ({ getTracks: () => tracks }));
  stt.mockReset();
  stt.mockResolvedValue('what is a resistor');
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

const mount = async (el = <Harness />) => { await act(async () => { root.render(el); }); };

describe('MicButton', () => {
  it('is a named, keyboard-reachable toggle button (not pressed while idle)', async () => {
    await mount();
    expect(mic().getAttribute('aria-label')).toBe('Speak');
    expect(mic().getAttribute('aria-pressed')).toBe('false');
    expect(mic().tabIndex).toBeGreaterThanOrEqual(0);
    expect(mic().title).toMatch(/Enter or Space/);
  });

  it('Enter starts recording and Space stops and sends; the transcript is handed over', async () => {
    await mount();
    await key(mic(), 'Enter');
    expect(mic().getAttribute('aria-pressed')).toBe('true');
    expect(mic().getAttribute('aria-label')).toBe('Stop & send');
    expect(q('[data-testid="voice-panel"]')!.getAttribute('data-voice-state')).toBe('recording');
    expect(q('[data-testid="mic-stop"]')!.textContent).toContain('Stop & send');
    expect(q('[data-testid="mic-cancel"]')!.textContent).toContain('Cancel');
    await act(async () => { t += 2000; vi.advanceTimersByTime(2000); });
    expect(q('[data-testid="mic-timer"]')!.textContent).toContain('0:02');
    await key(mic(), ' ');
    await flush();
    expect(stt).toHaveBeenCalledTimes(1);
    expect(transcripts).toEqual(['what is a resistor']);
    expect(q('[data-testid="voice-panel"]')!.getAttribute('data-voice-state')).toBe('idle');
    tracks.forEach((x) => expect(x.stop).toHaveBeenCalled());
  });

  it('the Stop & send button sends, and Cancel discards without any speech request', async () => {
    await mount();
    await key(mic(), 'Enter');
    await act(async () => { t += 1500; vi.advanceTimersByTime(1500); });
    await act(async () => { q('[data-testid="mic-cancel"]')!.click(); });
    await flush();
    expect(stt).not.toHaveBeenCalled();
    expect(transcripts).toEqual([]);
    expect(q('[data-testid="voice-panel"]')!.getAttribute('data-voice-state')).toBe('idle');
    tracks.forEach((x) => expect(x.stop).toHaveBeenCalled());

    await key(mic(), 'Enter');
    await act(async () => { t += 1500; vi.advanceTimersByTime(1500); });
    await act(async () => { q('[data-testid="mic-stop"]')!.click(); });
    await flush();
    expect(stt).toHaveBeenCalledTimes(1);
  });

  it('announces state changes in a polite live region and shows the transcribing state', async () => {
    let resolve!: (s: string) => void;
    stt.mockImplementation(() => new Promise<string>((r) => { resolve = r; }));
    await mount();
    const live = q('[data-testid="voice-status"]')!;
    expect(live.getAttribute('aria-live')).toBe('polite');
    await key(mic(), 'Enter');
    expect(live.textContent).toMatch(/Listening/);
    await act(async () => { t += 1500; vi.advanceTimersByTime(1500); });
    await key(mic(), 'Enter');
    await flush();
    expect(live.textContent).toBe('Transcribing…');
    expect(mic().getAttribute('aria-busy')).toBe('true');
    await act(async () => { resolve('ok'); });
    await flush();
    expect(transcripts).toEqual(['ok']);
  });

  it('shows the permission wait, then recovery help with Try again when access is denied', async () => {
    let reject!: (e: unknown) => void;
    gum.mockImplementationOnce(() => new Promise((_r, rj) => { reject = rj; }));
    await mount();
    await key(mic(), 'Enter');
    expect(q('[data-testid="voice-panel"]')!.getAttribute('data-voice-state')).toBe('requesting');
    expect(q('[data-testid="voice-panel"]')!.textContent).toContain('Waiting for microphone permission');
    await act(async () => { reject({ name: 'NotAllowedError' }); });
    await flush();
    const err = q('[data-testid="mic-error"]')!;
    expect(err.getAttribute('data-error')).toBe('denied');
    expect(err.textContent).toMatch(/site settings/);
    // Try again asks for the microphone again and recovers.
    await act(async () => { q('[data-testid="mic-retry"]')!.click(); });
    await flush();
    expect(gum).toHaveBeenCalledTimes(2);
    expect(q('[data-testid="voice-panel"]')!.getAttribute('data-voice-state')).toBe('recording');
  });

  it('a missing device and a too-short recording each get their own message', async () => {
    gum.mockRejectedValueOnce({ name: 'NotFoundError' });
    await mount();
    await key(mic(), 'Enter');
    await flush();
    expect(q('[data-testid="mic-error"]')!.getAttribute('data-error')).toBe('noDevice');
    await act(async () => { q('[data-testid="mic-dismiss"]')!.click(); });
    await key(mic(), 'Enter');
    await key(mic(), 'Enter'); // stopped right away
    await flush();
    expect(q('[data-testid="mic-error"]')!.getAttribute('data-error')).toBe('tooShort');
    expect(stt).not.toHaveBeenCalled();
  });

  it('when speech-to-text is unavailable it says so once, disables the mic and does not retry', async () => {
    stt.mockRejectedValue(new AiError('unavailable', { code: 'insufficient_credits' }));
    await mount();
    await key(mic(), 'Enter');
    await act(async () => { t += 1500; vi.advanceTimersByTime(1500); });
    await key(mic(), 'Enter');
    await flush();
    const err = q('[data-testid="mic-error"]')!;
    expect(err.textContent).toContain('Voice input is unavailable right now');
    expect(q('[data-testid="mic-retry"]')).toBeNull();
    expect(mic().disabled).toBe(true);
    expect(mic().title).toContain('unavailable');
    await key(mic(), 'Enter');
    expect(stt).toHaveBeenCalledTimes(1);
    expect(gum).toHaveBeenCalledTimes(1);
  });

  it('leaving the step (session abort) cancels a recording and stops the microphone', async () => {
    await mount();
    await key(mic(), 'Enter');
    expect(mic().getAttribute('aria-pressed')).toBe('true');
    await act(async () => { controller.abort(); });
    await flush();
    expect(q('[data-testid="voice-panel"]')!.getAttribute('data-voice-state')).toBe('idle');
    expect(stt).not.toHaveBeenCalled();
    tracks.forEach((x) => expect(x.stop).toHaveBeenCalled());
  });

  it('unmounting while recording stops the microphone', async () => {
    await mount();
    await key(mic(), 'Enter');
    act(() => root.unmount());
    tracks.forEach((x) => expect(x.stop).toHaveBeenCalled());
    root = createRoot(host);
  });

  it('is disabled when AI is off', async () => {
    await mount(<Harness disabled />);
    expect(mic().disabled).toBe(true);
  });
});
