// Voice input for the tutor composer. The recorder service (services/recorder.ts) owns the recording state
// machine; this hook connects it to React, to Sarvam Saaras (speech-to-text) and to the lesson session:
// a step, lesson or language change cancels a recording or a transcription in flight.
import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { stt as apiStt, type AiLang } from '../services/api';
import { getAiStatus, subscribeAiStatus } from '../services/aiStatusStore';
import { browserDeps, createRecorder, type Recorder, type RecorderDeps, type RecorderState } from '../services/recorder';

export type { RecorderState } from '../services/recorder';

export interface VoiceInputOptions {
  lang: AiLang;
  getSignal: () => AbortSignal;
  onTranscript: (text: string) => void;
  /** Tests inject fake devices. Defaults to the browser's. */
  deps?: RecorderDeps | null;
}

export interface VoiceInput {
  state: RecorderState;
  start: () => Promise<void>;
  /** Stop and send for transcription. */
  stop: () => void;
  /** Stop and discard. */
  cancel: () => void;
  /** Clear an error. */
  dismiss: () => void;
}

export function useVoiceInput(opts: VoiceInputOptions): VoiceInput {
  const optsRef = useRef(opts);
  useEffect(() => { optsRef.current = opts; });
  const abortOff = useRef<(() => void) | null>(null);

  /* eslint-disable react-hooks/refs -- the callbacks only read the ref when the recorder calls them, never during render */
  const recorder: Recorder = useMemo(
    () =>
      createRecorder(opts.deps !== undefined ? opts.deps : browserDeps(), {
        transcribe: (blob, signal) => apiStt(blob, optsRef.current.lang, { signal }),
        onTranscript: (text) => optsRef.current.onTranscript(text),
      }),
    /* eslint-enable react-hooks/refs */
    // The recorder lives as long as the component; options are read through the ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const state = useSyncExternalStore(recorder.subscribe, recorder.getState, recorder.getState);

  // Leaving the step (or lesson) cancels whatever the recorder is doing.
  const start = useCallback(async () => {
    abortOff.current?.();
    const signal = optsRef.current.getSignal();
    const onAbort = () => recorder.cancel();
    signal.addEventListener('abort', onAbort, { once: true });
    abortOff.current = () => signal.removeEventListener('abort', onAbort);
    await recorder.start();
  }, [recorder]);

  // Once the recorder is idle again, the abort hook is not needed.
  useEffect(() => {
    if (state.kind === 'idle') { abortOff.current?.(); abortOff.current = null; }
  }, [state.kind]);

  // "Unavailable" is sticky so that a dead provider is not hit again; it clears when the AI is reported available.
  useEffect(() => subscribeAiStatus(() => {
    const s = recorder.getState();
    if (getAiStatus().state === 'available' && s.kind === 'error' && s.error === 'unavailable') recorder.dismiss();
  }), [recorder]);

  useEffect(() => () => { abortOff.current?.(); recorder.dispose(); }, [recorder]);

  return { state, start, stop: recorder.stop, cancel: recorder.cancel, dismiss: recorder.dismiss };
}
