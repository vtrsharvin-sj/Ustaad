// Listen / Pause / Stop / Replay, mute and speed for one piece of text (task 11.6).
// Modular on purpose: the tutor panel is restyled in task 11.11 and only needs to mount this.
import { Globe, Loader2, Pause, Play, RotateCcw, Square, Volume2, VolumeX } from 'lucide-react';
import { SPEEDS, type NarrationLang } from '../../services/narration';
import { useNarration, type UseNarration } from '../../hooks/useNarration';
import { useUstaadT } from '../../i18n/useUstaadT';
import './NarrationControls.css';

export interface NarrationControlsProps {
  /** The text to read. */
  text: string;
  lang: NarrationLang;
  /** Identifies this text, so the controls only show playback state for their own text. */
  id: string;
  /** Narration service binding; the app-wide one by default (tests inject their own). */
  narration?: UseNarration;
}

const speedLabel = (s: number) => `${s}×`;
const LANG_KEY = { 'en-IN': 'narration.langEn', 'hi-IN': 'narration.langHi', 'ta-IN': 'narration.langTa' } as const;

export function NarrationControls({ text, lang, id, narration }: NarrationControlsProps) {
  const own = useNarration();
  const n = narration ?? own;
  const { t } = useUstaadT();
  const mine = n.currentId === id;
  const state = mine ? n.state : n.state === 'unavailable' ? 'unavailable' : 'idle';
  const active = state === 'loading' || state === 'playing' || state === 'paused';
  // Which voice is speaking is always stated, so the learner never guesses.
  const speaking = mine && (state === 'playing' || state === 'paused');
  const providerLabel = n.provider === 'browser' ? t('narration.providerBrowser') : t('narration.providerSarvam');

  const onMain = () => {
    if (state === 'playing') void n.pause();
    else if (state === 'paused') void n.resume();
    else if (state === 'loading') n.stop();
    else void n.play(text, lang, { id });
  };
  const mainLabel =
    state === 'playing' ? t('narration.pause')
      : state === 'paused' ? t('narration.resume')
        : state === 'loading' ? t('narration.loading')
          : t('narration.listen');
  const MainIcon = state === 'playing' ? Pause : state === 'loading' ? Loader2 : Play;

  return (
    <div className="ustaad-narration" role="group" aria-label={speaking ? `${t('narration.group')}: ${providerLabel}` : t('narration.group')} data-narration-state={state} data-narration-provider={mine ? n.provider : undefined}>
      <div className="ustaad-narration__row">
        {state === 'unavailable' ? (
          <>
            <span className="ustaad-narration__status" role="status">{t('narration.unavailable')}</span>
            <button type="button" className="ustaad-chip-btn" onClick={() => void n.retry({ text, lang, id })}>
              <RotateCcw size={14} aria-hidden="true" /> {t('common.retry')}
            </button>
            {n.browserAvailable && (
              <button type="button" className="ustaad-chip-btn" data-narration-action="browser" onClick={() => void n.playBrowser(text, lang, { id })}>
                <Globe size={14} aria-hidden="true" /> {t('narration.browserVoice')}
              </button>
            )}
          </>
        ) : state === 'noVoice' ? (
          <span className="ustaad-narration__status" role="status">{t('narration.noVoice', { language: t(LANG_KEY[lang]) })}</span>
        ) : (
          <>
            <button type="button" className="ustaad-chip-btn" onClick={onMain} aria-busy={state === 'loading'}>
              <MainIcon size={14} aria-hidden="true" className={state === 'loading' ? 'ustaad-narration__spin' : undefined} /> {mainLabel}
            </button>
            {active && (
              <button type="button" className="ustaad-chip-btn" onClick={() => n.stop()}>
                <Square size={14} aria-hidden="true" /> {t('narration.stop')}
              </button>
            )}
            {!active && mine && n.canReplay && state !== 'error' && (
              <button type="button" className="ustaad-chip-btn" onClick={() => void n.replay()}>
                <RotateCcw size={14} aria-hidden="true" /> {t('narration.replay')}
              </button>
            )}
            {speaking && (
              <span className="ustaad-narration__status ustaad-narration__provider" role="status">{providerLabel}</span>
            )}
            {!active && n.providerPref === 'browser' && (
              <button type="button" className="ustaad-chip-btn" onClick={() => n.setProvider('auto')}>
                {t('narration.useSarvam')}
              </button>
            )}
            {state === 'error' && (
              <button type="button" className="ustaad-chip-btn" onClick={() => void n.retry({ text, lang, id })}>
                <RotateCcw size={14} aria-hidden="true" /> {t('common.retry')}
              </button>
            )}
          </>
        )}
        <button
          type="button"
          className={`ustaad-chip-btn ustaad-narration__mute${n.muted ? ' on' : ''}`}
          aria-pressed={n.muted}
          aria-label={n.muted ? t('narration.unmute') : t('narration.mute')}
          title={n.muted ? t('narration.unmute') : t('narration.mute')}
          onClick={() => n.setMuted(!n.muted)}
        >
          {n.muted ? <VolumeX size={16} aria-hidden="true" /> : <Volume2 size={16} aria-hidden="true" />}
        </button>
      </div>
      <div className="ustaad-narration__speeds" role="group" aria-label={t('narration.speed')}>
        {SPEEDS.map((s) => (
          <button
            key={s}
            type="button"
            className={`ustaad-chip-btn ustaad-narration__speed${n.speed === s ? ' on' : ''}`}
            aria-pressed={n.speed === s}
            onClick={() => n.setSpeed(s)}
          >
            {speedLabel(s)}
          </button>
        ))}
      </div>
    </div>
  );
}
