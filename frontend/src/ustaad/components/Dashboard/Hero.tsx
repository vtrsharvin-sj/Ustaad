import { useEffect, useRef, useState, type RefObject } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Clock, Cpu, ListChecks, PartyPopper } from 'lucide-react';
import type { BoardKind, LessonV2 } from '../../core/types';
import { estimateMinutes } from '../../core/duration';
import { Badge, Button } from '../../design/components';
import { HeroScene } from './HeroScene';
import { useUstaadT } from '../../i18n/useUstaadT';
import { useLocalizedLesson } from '../../lessons/localize';
import { EnglishMarker } from '../EnglishMarker';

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
  /** Module number of the recommended topic (internal name: level). */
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

/** True while the element is at least partly on screen. Assumes visible when IntersectionObserver is missing. */
function useInView(ref: RefObject<Element | null>): boolean {
  const [inView, setInView] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
  return inView;
}

/**
 * Phone-only bar that keeps Continue reachable once the hero's own button has scrolled away. It is
 * always in the layout (so its height is known and the page reserves room for it) but is hidden and
 * removed from the accessibility tree while the hero button is on screen. Hidden by CSS from 768px up.
 */
function StickyContinue({ to, label, watch }: { to: string; label: string; watch: RefObject<HTMLAnchorElement | null> }) {
  const inView = useInView(watch);
  const barRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bar = barRef.current;
    if (!bar || typeof ResizeObserver === 'undefined') return;
    const root = document.documentElement;
    const publish = () => root.style.setProperty('--u-sticky-h', `${Math.ceil(bar.getBoundingClientRect().height)}px`);
    publish();
    const ro = new ResizeObserver(publish);
    ro.observe(bar);
    return () => {
      ro.disconnect();
      root.style.removeProperty('--u-sticky-h');
    };
  }, []);
  return (
    <div
      ref={barRef}
      className={`u-sticky-cta${inView ? '' : ' is-shown'}`}
      aria-hidden={inView ? true : undefined}
      inert={inView ? true : undefined}
      data-testid="sticky-continue"
    >
      <Link
        to={to}
        className="uc uc-btn uc-btn--primary uc-btn--lg"
        tabIndex={inView ? -1 : undefined}
        onPointerEnter={preloadEditor}
        onTouchStart={preloadEditor}
      >
        <span>{label}</span>
        <span className="uc-btn__icon" aria-hidden="true"><ArrowRight size={18} /></span>
      </Link>
    </div>
  );
}

/**
 * Continue-learning card: course name, the module and topic to resume, where in the topic, and
 * one primary action. Kept short so the current module's topics fit above the fold.
 */
export function Hero({ greeting, level, lesson, step, resuming, isNew, doneLink, onReviewFirst }: HeroProps) {
  const { t } = useUstaadT();
  const loc = useLocalizedLesson(lesson);
  const courseName = t('course.name');
  const goRef = useRef<HTMLAnchorElement>(null);
  const levelLine = t('dashboard.currentLevel', { level, title: t(`levels.${level}`) });

  if (!lesson) {
    return (
      <section className="u-hero u-hero--done" aria-labelledby="u-hero-title">
        <div className="u-hero__main">
          <p className="u-hero__greeting">{greeting}</p>
          <h1 id="u-hero-title" className="u-hero__title">{courseName}</h1>
          <div className="u-hero__next">
            <Badge tone="success" icon={<ListChecks size={14} />}>{levelLine}</Badge>
            <h2 className="u-hero__lesson">{t('dashboard.allDone.title')}</h2>
            <p className="u-hero__tagline">{t('dashboard.allDone.body')}</p>
          </div>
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
          <div className="u-hero__plate u-hero__plate--done"><PartyPopper size={56} strokeWidth={1.5} /></div>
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
      <StickyContinue to={to} label={ctaLabel} watch={goRef} />
      <div className="u-hero__main">
        <p className="u-hero__greeting">{greeting}</p>
        <h1 id="u-hero-title" className="u-hero__title">{courseName}</h1>
        {isNew && <p className="u-hero__prompt">{t('dashboard.emptyPrompt')}</p>}
        <div className="u-hero__next">
          <span className="u-hero__eyebrow">{levelLine}</span>
          <h2 className="u-hero__lesson">
            <span className="u-hero__num">{t('lesson.number', { num: lesson.num })} —</span> {loc?.title ?? lesson.title}
            {loc?.fallback && <> <EnglishMarker /></>}
          </h2>
          <p className="u-hero__tagline">{loc?.tagline ?? lesson.tagline}</p>
          <ul className="u-hero__meta">
            {resuming && (
              <li className="u-hero__resume">
                {t('dashboard.resumeAt', { current: Math.min(step + 1, total), total })}
              </li>
            )}
            <li><Cpu size={15} aria-hidden="true" />{BOARD_NAMES[lesson.board]}</li>
            <li><Clock size={15} aria-hidden="true" />{t('lesson.minutes', { min: minutes })}</li>
            <li><ListChecks size={15} aria-hidden="true" />{t('lesson.steps', { count: total })}</li>
          </ul>
        </div>
        <div className="u-hero__cta">
          <Link
            to={to}
            ref={goRef}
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
      <div className="u-hero__art">
        <HeroScene illustration={lesson.illustration} />
      </div>
    </section>
  );
}
