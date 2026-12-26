import { Link } from 'react-router-dom';
import { ArrowRight, Clock, Cpu, ListChecks, PartyPopper } from 'lucide-react';
import type { BoardKind, LessonV2 } from '../../core/types';
import { estimateMinutes } from '../../core/duration';
import { Badge, Button } from '../../design/components';
import { Illustration } from '../../design/illustrations';
import { useUstaadT } from '../../i18n/useUstaadT';

/** Board names are product names, so they are not translated. */
export const BOARD_NAMES: Record<BoardKind, string> = {
  'arduino-uno': 'Arduino Uno',
  'arduino-nano': 'Arduino Nano',
  'arduino-mega': 'Arduino Mega',
  'raspberry-pi-pico': 'Raspberry Pi Pico',
  esp32: 'ESP32',
};

/** Loads the editor chunk ahead of the click. Same module App.tsx lazy-loads, so the bundler shares it. */
let editorPreloaded = false;
export function preloadEditor(): void {
  if (editorPreloaded) return;
  editorPreloaded = true;
  void import('../../../pages/EditorPage').catch(() => {
    editorPreloaded = false;
  });
}

export interface HeroProps {
  greeting: string;
  level: number;
  /** Null when every lesson is complete. */
  lesson: LessonV2 | null;
  /** Zero-based step to open. */
  step: number;
  resuming: boolean;
  isNew: boolean;
  /** Where the all-done state sends the learner. Only real routes are passed. */
  doneLink: { to: string; label: string } | null;
  onReviewFirst: () => void;
}

/** Traces and pads behind the illustration. Decorative. */
function CircuitBackdrop() {
  return (
    <svg className="u-hero__traces" viewBox="0 0 320 240" fill="none" aria-hidden="true" focusable="false">
      <g stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M0 60h70l22 22h60" />
        <path d="M0 120h40l18 18h54" />
        <path d="M320 40h-80l-20 20h-40" />
        <path d="M320 180h-60l-24-24h-48" />
        <path d="M110 240v-36l22-22" />
        <path d="M210 0v34l-20 20" />
      </g>
      <g fill="currentColor">
        <circle cx="152" cy="82" r="3.5" />
        <circle cx="112" cy="138" r="3.5" />
        <circle cx="180" cy="60" r="3.5" />
        <circle cx="188" cy="156" r="3.5" />
        <circle cx="132" cy="182" r="3.5" />
        <circle cx="190" cy="54" r="3.5" />
      </g>
    </svg>
  );
}

export function Hero({ greeting, level, lesson, step, resuming, isNew, doneLink, onReviewFirst }: HeroProps) {
  const { t } = useUstaadT();
  const levelLine = t('dashboard.currentLevel', { level, title: t(`levels.${level}`) });

  if (!lesson) {
    return (
      <section className="u-hero u-hero--done" aria-labelledby="u-hero-title">
        <div className="u-hero__main">
          <Badge tone="success" icon={<ListChecks size={14} />}>{levelLine}</Badge>
          <h1 id="u-hero-title" className="u-hero__title">{greeting}</h1>
          <h2 className="u-hero__lesson">{t('dashboard.allDone.title')}</h2>
          <p className="u-hero__tagline">{t('dashboard.allDone.body')}</p>
          <div className="u-hero__cta">
            {doneLink ? (
              <Link to={doneLink.to} className="uc uc-btn uc-btn--primary uc-btn--lg">
                <span>{doneLink.label}</span>
              </Link>
            ) : (
              <Button variant="primary" size="lg" onClick={onReviewFirst} trailingIcon={<ArrowRight size={18} />}>
                {t('dashboard.allDone.reviewLesson')}
              </Button>
            )}
          </div>
        </div>
        <div className="u-hero__art" aria-hidden="true">
          <CircuitBackdrop />
          <div className="u-hero__plate u-hero__plate--done"><PartyPopper size={72} strokeWidth={1.5} /></div>
        </div>
      </section>
    );
  }

  const total = lesson.steps.length;
  const minutes = estimateMinutes(lesson);
  const ctaLabel = resuming
    ? t('common.continueLearning')
    : lesson.num === 1
      ? t('dashboard.startLesson1')
      : t('dashboard.startLesson', { num: lesson.num });
  const to = `/learn/${lesson.id}${step > 0 ? `?step=${step}` : ''}`;

  return (
    <section className="u-hero" aria-labelledby="u-hero-title">
      <div className="u-hero__main">
        <Badge tone="primary">{levelLine}</Badge>
        <h1 id="u-hero-title" className="u-hero__title">{greeting}</h1>
        {isNew && <p className="u-hero__prompt">{t('dashboard.emptyPrompt')}</p>}
        <div className="u-hero__next">
          <span className="u-hero__eyebrow">{isNew ? t('dashboard.newHere') : t('dashboard.recommended')}</span>
          <h2 className="u-hero__lesson">
            <span className="u-hero__num">{t('lesson.number', { num: lesson.num })}</span> {lesson.title}
          </h2>
          <p className="u-hero__tagline">{lesson.tagline}</p>
          <ul className="u-hero__meta">
            <li><Cpu size={15} aria-hidden="true" />{BOARD_NAMES[lesson.board]}</li>
            <li><Clock size={15} aria-hidden="true" />{t('lesson.minutes', { min: minutes })}</li>
            <li><ListChecks size={15} aria-hidden="true" />{t('lesson.steps', { count: total })}</li>
          </ul>
          {resuming && (
            <p className="u-hero__resume">
              {t('dashboard.resumeAt', { current: Math.min(step + 1, total), total })}
            </p>
          )}
        </div>
        <div className="u-hero__cta">
          <Link
            to={to}
            className="uc uc-btn uc-btn--primary uc-btn--lg u-hero__go"
            onPointerEnter={preloadEditor}
            onFocus={preloadEditor}
            onTouchStart={preloadEditor}
          >
            <span>{ctaLabel}</span>
            <span className="uc-btn__icon" aria-hidden="true"><ArrowRight size={18} /></span>
          </Link>
        </div>
      </div>
      <div className="u-hero__art" aria-hidden="true">
        <CircuitBackdrop />
        <div className="u-hero__plate">
          <Illustration id={lesson.illustration} size={152} />
        </div>
      </div>
    </section>
  );
}
