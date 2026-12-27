// Microphone control for the tutor composer, in two parts:
//   MicButton  the round button. Hold it (mouse, touch) to speak and release to send, or tap it / press Enter or
//              Space to start, and again to stop. A press shorter than HOLD_MS keeps recording (tap-to-toggle).
//   MicPanel   the status line above the message box: permission wait, a pulsing recording dot with the timer and a
//              level meter and the "Stop & send" and "Cancel" buttons, the transcribing spinner, and error recovery.
// State changes are announced through a polite live region (the ticking timer itself is hidden from it).
import { useEffect, useRef } from 'react';
import { AlertCircle, Loader2, Mic, MicOff, Square } from 'lucide-react';
import type { VoiceInput } from '../../hooks/useVoiceInput';
import { useUstaadT } from '../../i18n/useUstaadT';
import { formatElapsed, MAX_RECORDING_MS, type RecorderErrorKind } from '../../services/recorder';

/** A press at least this long is "hold to talk": releasing sends. A shorter press leaves the mic open. */
export const HOLD_MS = 450;

export interface MicButtonProps {
  voice: VoiceInput;
  /** AI is unreachable or a request is pending: the mic is off. */
  disabled?: boolean;
  disabledTitle?: string;
}

const ERROR_KEY: Record<RecorderErrorKind, string> = {
  denied: 'tutor.composer.errDenied',
  noDevice: 'tutor.composer.errNoDevice',
  tooShort: 'tutor.composer.tooShort',
  unavailable: 'tutor.composer.errUnavailable',
  failed: 'tutor.composer.errFailed',
  noSpeech: 'tutor.composer.noSpeech',
};

export function MicButton({ voice, disabled, disabledTitle }: MicButtonProps) {
  const { t } = useUstaadT();
  const { state } = voice;
  const recording = state.kind === 'recording';
  const busy = state.kind === 'requesting' || state.kind === 'transcribing';
  const stuck = state.kind === 'error' && state.error === 'unavailable';
  const off = !!disabled || stuck;
  const downAt = useRef(0);
  const ignoreUp = useRef(false);
  const voiceRef = useRef(voice);
  useEffect(() => { voiceRef.current = voice; });

  const toggle = () => {
    const v = voiceRef.current;
    if (v.state.kind === 'recording') v.stop();
    else if (v.state.kind === 'idle' || v.state.kind === 'error') void v.start();
  };

  const label = recording ? t('tutor.composer.stopSend') : state.kind === 'transcribing' ? t('tutor.composer.transcribing') : t('tutor.composer.mic');
  const title = stuck ? t('tutor.composer.errUnavailable') : off && disabledTitle ? disabledTitle : t('tutor.composer.micKeyboard');

  return (
    <button
      type="button"
      className={`u-tutor__mic${recording ? ' recording' : ''}`}
      data-testid="mic"
      data-voice-state={state.kind}
      aria-label={label}
      aria-pressed={recording}
      aria-busy={busy || undefined}
      title={title}
      aria-disabled={busy || undefined}
      disabled={off}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* not capturable */ }
        if (voiceRef.current.state.kind === 'recording') { // tap-to-toggle: this press stops it
          ignoreUp.current = true;
          voiceRef.current.stop();
          return;
        }
        ignoreUp.current = false;
        downAt.current = Date.now();
        void voiceRef.current.start();
      }}
      onPointerUp={() => {
        if (ignoreUp.current) { ignoreUp.current = false; return; }
        // Held long enough: release sends. A quick tap keeps recording until Stop & send or another tap.
        if (voiceRef.current.state.kind === 'recording' && Date.now() - downAt.current >= HOLD_MS) voiceRef.current.stop();
      }}
      onPointerCancel={() => { ignoreUp.current = false; }}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); toggle(); }
      }}
      onKeyUp={(e) => { if (e.key === ' ') e.preventDefault(); }}
      // Screen readers and switch devices activate with a click that has no pointer detail.
      onClick={(e) => { if (e.detail === 0) toggle(); }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {busy ? <Loader2 size={20} className="u-tutor__spin" aria-hidden="true" />
        : recording ? <Square size={18} aria-hidden="true" />
        : stuck || off ? <MicOff size={20} aria-hidden="true" />
        : <Mic size={20} aria-hidden="true" />}
    </button>
  );
}

/** The panel's buttons disappear when used; return keyboard focus to the mic so the learner keeps their place. */
function focusMic(from: HTMLElement): void {
  from.closest('.u-tutor__composer')?.querySelector<HTMLElement>('[data-testid="mic"]')?.focus();
}

export function MicPanel({ voice }: { voice: VoiceInput }) {
  const { t } = useUstaadT();
  const { state } = voice;
  const errorRef = useRef<HTMLDivElement>(null);
  // Move attention to recovery help so that keyboard and screen-reader users find "Try again".
  useEffect(() => {
    if (state.kind === 'error' && state.error === 'denied') errorRef.current?.querySelector('button')?.focus();
  }, [state]);

  let announce = '';
  if (state.kind === 'requesting') announce = t('tutor.composer.requesting');
  else if (state.kind === 'recording') announce = t('tutor.composer.listening');
  else if (state.kind === 'transcribing') announce = t('tutor.composer.transcribing');
  else if (state.kind === 'error') announce = t(ERROR_KEY[state.error]);

  return (
    <div className="u-tutor__voicepanel" data-testid="voice-panel" data-voice-state={state.kind}>
      <span className="u-tutor__sr" role="status" aria-live="polite" data-testid="voice-status">{announce}</span>

      {state.kind === 'requesting' && (
        <div className="u-tutor__voiceline" aria-hidden="true">
          <Loader2 size={16} className="u-tutor__spin" />
          <span>{t('tutor.composer.requesting')}</span>
        </div>
      )}

      {state.kind === 'recording' && (
        <div className="u-tutor__voiceline u-tutor__voiceline--rec">
          <span className="u-tutor__recdot" aria-hidden="true" />
          <span className="u-tutor__rectext" aria-hidden="true">{t('tutor.composer.recording')}</span>
          <span className="u-tutor__timer" data-testid="mic-timer" aria-hidden="true">
            {formatElapsed(state.elapsedMs)} / {formatElapsed(MAX_RECORDING_MS)}
          </span>
          <span className="u-tutor__level" aria-hidden="true" data-testid="mic-level">
            <span className="u-tutor__levelbar" style={{ transform: `scaleX(${Math.max(0.04, state.level)})` }} />
          </span>
          <span className="u-tutor__voicebtns">
            <button type="button" className="u-tutor__voicebtn u-tutor__voicebtn--primary" data-testid="mic-stop" onClick={(e) => { focusMic(e.currentTarget); voice.stop(); }}>
              <Square size={14} aria-hidden="true" />{t('tutor.composer.stopSend')}
            </button>
            <button type="button" className="u-tutor__voicebtn" data-testid="mic-cancel" onClick={(e) => { focusMic(e.currentTarget); voice.cancel(); }}>
              {t('tutor.composer.cancelRec')}
            </button>
          </span>
        </div>
      )}

      {state.kind === 'transcribing' && (
        <div className="u-tutor__voiceline" aria-hidden="true">
          <Loader2 size={16} className="u-tutor__spin" />
          <span>{t('tutor.composer.transcribing')}</span>
          <button type="button" className="u-tutor__voicebtn" data-testid="mic-cancel" onClick={(e) => { focusMic(e.currentTarget); voice.cancel(); }}>{t('tutor.composer.cancelRec')}</button>
        </div>
      )}

      {state.kind === 'error' && (
        <div ref={errorRef} className="u-tutor__voiceline u-tutor__voiceline--err" data-testid="mic-error" data-error={state.error}>
          <AlertCircle size={16} aria-hidden="true" className="u-tutor__voiceicon" />
          <span className="u-tutor__voicemsg">
            {state.error === 'denied' && <strong>{t('tutor.composer.errDeniedTitle')} </strong>}
            {t(ERROR_KEY[state.error])}
          </span>
          {state.error !== 'unavailable' && (
            <button type="button" className="u-tutor__voicebtn" data-testid="mic-retry" onClick={() => void voice.start()}>
              {t('tutor.composer.tryAgain')}
            </button>
          )}
          <button type="button" className="u-tutor__voicebtn" data-testid="mic-dismiss" onClick={voice.dismiss}>
            {t('tutor.composer.dismiss')}
          </button>
        </div>
      )}
    </div>
  );
}
