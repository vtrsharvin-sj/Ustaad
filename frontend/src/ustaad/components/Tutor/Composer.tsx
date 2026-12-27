// Message box: a labelled textarea (Enter sends, Shift+Enter adds a line), Send, and a microphone button.
// The microphone works by holding the button (mouse, touch) or by pressing Enter/Space to start and stop (keyboard).
// MicButton / MicPanel (task 11.13) show the recording states, the timer and the permission guidance.
import { useEffect, useId, useRef } from 'react';
import { Send } from 'lucide-react';
import type { VoiceInput } from '../../hooks/useVoiceInput';
import { useUstaadT } from '../../i18n/useUstaadT';
import { MicButton, MicPanel } from './MicButton';

export interface ComposerProps {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  /** A request is pending: sending waits, typing does not. */
  busy: boolean;
  /** The AI tutor is unreachable: sending and voice are off. */
  aiOff: boolean;
  aiOffTitle?: string;
  voice: VoiceInput;
  /** Changes when a voice transcript was put in the box; the box takes focus. */
  focusToken?: number;
}

const MAX_HEIGHT = 112;

export function Composer({ value, onChange, onSend, busy, aiOff, aiOffTitle, voice, focusToken }: ComposerProps) {
  const { t } = useUstaadT();
  const id = useId();
  const ref = useRef<HTMLTextAreaElement>(null);
  // Grow with the text up to a limit; shrink back when it is cleared.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT)}px`;
  }, [value]);

  // A transcript was placed in the box: put the cursor there so the learner can check it and press Send.
  useEffect(() => {
    if (focusToken) ref.current?.focus();
  }, [focusToken]);
  const canSend = !busy && !aiOff && value.trim().length > 0;

  return (
    <div className="u-tutor__composer">
      <div className="u-tutor__composerhead">
        <label htmlFor={id} className="u-tutor__label">{t('tutor.composer.label')}</label>
      </div>
      <MicPanel voice={voice} />
      <div className="u-tutor__composerrow">
        <textarea
          id={id}
          ref={ref}
          className="ustaad-textarea u-tutor__textarea"
          value={value}
          rows={1}
          placeholder={t('tutor.composer.placeholder')}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (canSend) onSend();
            }
          }}
        />
        <MicButton voice={voice} disabled={aiOff || busy} disabledTitle={aiOffTitle} />
        <button type="button" className="u-tutor__send" aria-label={t('tutor.composer.send')} title={aiOffTitle ?? t('tutor.composer.send')} disabled={!canSend} onClick={onSend}>
          <Send size={18} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
