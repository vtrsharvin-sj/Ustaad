// Tutor header: avatar (its expression follows what is happening), the learning objective, XP and voice controls.
// The docked panel on /editor has no workspace top bar, so there it also carries the language switch and a close button.
import { LayoutList, Star, Volume2, VolumeX, X } from 'lucide-react';
import { Avatar, type AvatarState } from '../../design/Avatar';
import { EnglishMarker } from '../EnglishMarker';
import { useUstaadT } from '../../i18n/useUstaadT';
import { LANG_NAMES, LANG_SHORT, type Lang } from '../../hooks/tutorTypes';

export interface TutorHeaderProps {
  avatar: AvatarState;
  /** Topic line and objective (docked panel). In the workspace the top bar shows these, so they are omitted. */
  topic?: { num: number; title: string; objective: string; englishFallback: boolean };
  /** "Step 2 of 4 · Wire", shown in the workspace. */
  stepLine?: string;
  xp: number;
  autoVoice: boolean;
  onToggleVoice: () => void;
  lang: Lang;
  /** Show the language switch (docked panel only). */
  showLang: boolean;
  onLang: (l: Lang) => void;
  /** Open the topic picker (docked panel only). */
  onOpenTopics?: () => void;
  onClose?: () => void;
}

export function TutorHeader(p: TutorHeaderProps) {
  const { t } = useUstaadT();
  const voiceLabel = p.autoVoice ? t('narration.autoOn') : t('narration.autoOff');
  return (
    <header className="u-tutor__header">
      <Avatar size={36} state={p.avatar} />
      <div className="u-tutor__headtext">
        <div className="u-tutor__name">{t('tutor.region')}</div>
        {p.topic ? (
          <div className="u-tutor__objective" title={p.topic.objective}>
            <span className="ustaad-topic-title u-tutor__topic">{t('tutor.topicLine', { num: p.topic.num, title: p.topic.title })}</span>
            {p.topic.englishFallback && <> <EnglishMarker /></>}
            {p.topic.objective && <span className="u-tutor__tagline">{p.topic.objective}</span>}
          </div>
        ) : p.stepLine ? (
          <div className="u-tutor__objective">{p.stepLine}</div>
        ) : null}
      </div>
      <span className="u-tutor__xp" title={t('tutor.xpLabel', { xp: p.xp })} aria-label={t('tutor.xpLabel', { xp: p.xp })}>
        <Star size={14} aria-hidden="true" /> {t('tutor.xp', { xp: p.xp })}
      </span>
      {p.showLang && (
        <div className="ustaad-lang-group" role="group" aria-label={t('tutor.langSwitch')}>
          {(['en-IN', 'hi-IN', 'ta-IN'] as Lang[]).map((l) => (
            <button key={l} type="button" className={`ustaad-lang-btn${p.lang === l ? ' active' : ''}`} aria-pressed={p.lang === l} onClick={() => p.onLang(l)} title={LANG_NAMES[l]} aria-label={LANG_NAMES[l]}>
              {LANG_SHORT[l]}
            </button>
          ))}
        </div>
      )}
      <button type="button" className={`u-tutor__iconbtn${p.autoVoice ? ' on' : ''}`} onClick={p.onToggleVoice} aria-pressed={p.autoVoice} aria-label={voiceLabel} title={voiceLabel}>
        {p.autoVoice ? <Volume2 size={18} aria-hidden="true" /> : <VolumeX size={18} aria-hidden="true" />}
      </button>
      {p.onOpenTopics && (
        <button type="button" className="u-tutor__iconbtn" onClick={p.onOpenTopics} aria-label={t('tutor.allTopics')} title={t('tutor.allTopics')}>
          <LayoutList size={18} aria-hidden="true" />
        </button>
      )}
      {p.onClose && (
        <button type="button" className="u-tutor__iconbtn" onClick={p.onClose} aria-label={t('tutor.hide')} title={t('tutor.hide')}>
          <X size={18} aria-hidden="true" />
        </button>
      )}
    </header>
  );
}
