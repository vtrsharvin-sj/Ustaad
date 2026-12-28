// Topic-complete screen (task 13.9). Shown in the tutor when the learner finishes a topic.
//  - new completion: illustration, title, skills learned, XP actually awarded in this topic,
//    module progress and the real unlock rule status, next topic, review and path actions
//  - review (the topic was already complete): a quiet "Topic reviewed" summary with no XP claims
// Everything shown comes from the progress document and the award record; nothing is estimated.
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Check, Map, RotateCcw } from 'lucide-react';
import { moduleStatus, nextTopicAfter, type ModuleStatus } from '../../core/celebration';
import { ACHIEVEMENTS } from '../../core/gamification';
import type { LessonV2 } from '../../core/types';
import { SuccessIllustration } from '../../design/illustrations';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useProgressSnapshot } from '../../hooks/useProgress';
import { useSafeNavigate, useTopicCompletion } from '../../hooks/useTopicCompletion';
import { useUstaadT } from '../../i18n/useUstaadT';
import { getLesson, LESSONS } from '../../lessons';
import { localizeLesson } from '../../lessons/localize';
import { getModule } from '../../lessons/modules';
import { lessonSession } from '../../services/lessonSession';
import { topicCompletion } from '../../services/topicCompletionLive';
import type { ProgressDoc } from '../../services/storage/types';
import { AchievementUnlocked } from './AchievementUnlocked';
import './celebration.css';

export interface NextTopicInfo {
  id: string;
  num: number;
  title: string;
}

export interface TopicCompleteViewProps {
  lesson: Pick<LessonV2, 'id' | 'num' | 'level' | 'skills'>;
  title: string;
  /** True when the topic was already complete before this visit. No XP is claimed. */
  review: boolean;
  /** XP actually awarded in this topic; ignored for a review. */
  xp: number;
  module: ModuleStatus;
  moduleTitle: string;
  next: NextTopicInfo | null;
  /** Achievement ids earned by this completion. */
  achievements: readonly string[];
  reducedMotion: boolean;
  onNext(id: string): void;
  onReview(): void;
  onPath(): void;
}

/** The sentence that says what is left before the next module opens, from the real rule. */
function RuleLine({ module }: { module: ModuleStatus }) {
  const { t } = useUstaadT();
  const req = module.nextRequirements;
  if (!req || module.nextModule === null) return null;
  const next = module.nextModule;
  let text: string;
  if (req.satisfied) text = t('complete.topic.rule.open', { next });
  else if (req.lessonsNeeded > 0 && !req.challengeDone) {
    text = t('complete.topic.rule.both', { next, count: req.lessonsNeeded, n: module.level, num: module.assessmentNum ?? module.level * 10 });
  } else if (req.lessonsNeeded > 0) text = t('complete.topic.rule.lessons', { next, count: req.lessonsNeeded });
  else text = t('complete.topic.rule.challenge', { next, n: module.level, num: module.assessmentNum ?? module.level * 10 });
  return <p className="u-tc__rule" data-testid="topic-complete-rule" data-satisfied={req.satisfied}>{text}</p>;
}

export function TopicCompleteView(p: TopicCompleteViewProps) {
  const { t } = useUstaadT();
  const headingRef = useRef<HTMLHeadingElement>(null);
  // Move focus to the result so keyboard and screen-reader users land on it.
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: false });
  }, []);
  const skills = [...new Set(p.lesson.skills ?? [])];
  const m = p.module;
  const earned = ACHIEVEMENTS.filter((a) => p.achievements.includes(a.id));
  return (
    <section
      className={`u-tc${p.review ? ' u-tc--review' : ''}${p.reducedMotion ? ' u-tc--static' : ''}`}
      data-testid="topic-done"
      data-variant={p.review ? 'review' : 'new'}
      aria-label={p.review ? t('complete.topic.reviewedTitle', { num: p.lesson.num }) : t('complete.topic.title', { num: p.lesson.num })}
    >
      {!p.review && !p.reducedMotion && typeof document !== 'undefined' && createPortal(
        <div className="u-topic-celebration" aria-hidden="true" key={p.lesson.id}>
          {Array.from({ length: 180 }, (_, i) => (
            <i key={i} style={{
              '--confetti-x': `${(i * 37 % 100)}%`,
              '--confetti-drift': `${(i * 29 % 180) - 90}px`,
              '--confetti-delay': `${Math.floor(i / 60) * 550 + (i % 12) * 35}ms`,
              '--confetti-duration': `${1800 + (i % 7) * 130}ms`,
              '--confetti-color': ['#f59e0b', '#14b8a6', '#6366f1', '#f472b6', '#38bdf8'][i % 5],
            } as React.CSSProperties} />
          ))}
        </div>, document.body
      )}
      <div className="u-tc__art" aria-hidden="true">
        {p.review ? <Check size={28} strokeWidth={2.5} className="u-tc__reviewmark" /> : <SuccessIllustration size={112} />}
      </div>
      <h2 className="u-tc__title" tabIndex={-1} ref={headingRef}>
        {p.review ? t('complete.topic.reviewedTitle', { num: p.lesson.num }) : t('complete.topic.title', { num: p.lesson.num })}
      </h2>
      <p className="u-tc__topic">{p.title}</p>

      {p.review ? (
        <p className="u-tc__quiet" data-testid="topic-review-note">{t('complete.topic.reviewedBody')}</p>
      ) : (
        <p className={`u-tc__xp${p.xp > 0 ? '' : ' u-tc__xp--none'}`} data-testid="topic-complete-xp" data-xp={p.xp}>
          {p.xp > 0 ? t('complete.topic.xpEarned', { count: p.xp }) : t('complete.topic.xpNone')}
        </p>
      )}

      {skills.length > 0 && (
        <div className="u-tc__block">
          <h3 className="u-tc__h">{t('complete.topic.skills')}</h3>
          <ul className="u-tc__chips" data-testid="topic-complete-skills">
            {skills.map((s) => <li key={s} className="u-tc__chip">{t(`skills.${s}`)}</li>)}
          </ul>
        </div>
      )}

      <div className="u-tc__block">
        <h3 className="u-tc__h">{t('complete.topic.module', { n: m.level })} <span className="u-tc__modtitle">{p.moduleTitle}</span></h3>
        <div
          className="u-tc__bar"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={m.total}
          aria-valuenow={m.done}
          aria-valuetext={t('complete.topic.moduleCount', { done: m.done, total: m.total })}
          data-testid="topic-complete-module"
          data-done={m.done}
          data-total={m.total}
        >
          <span className="u-tc__barfill" style={{ width: `${Math.round(m.fraction * 100)}%` }} />
        </div>
        <p className="u-tc__count">{t('complete.topic.moduleCount', { done: m.done, total: m.total })}</p>
        <RuleLine module={m} />
      </div>

      {!p.review && earned.length > 0 && (
        <div className="u-tc__block">
          <h3 className="u-tc__h">{t('complete.topic.newAchievements')}</h3>
          <ul className="u-tc__ach">
            {earned.map((a) => <li key={a.id}><AchievementUnlocked id={a.id} inline /></li>)}
          </ul>
        </div>
      )}

      <div className="u-tc__next">
        {p.next ? (
          <>
            <p className="u-tc__nextline" data-testid="topic-complete-next">{t('complete.topic.nextLine', { num: p.next.num, title: p.next.title })}</p>
            <button type="button" className="u-tc__btn u-tc__btn--primary" data-testid="topic-complete-next-btn" onClick={() => p.onNext(p.next!.id)}>
              <span>{t('complete.topic.next')}</span>
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </>
        ) : (
          <p className="u-tc__nextline" data-testid="topic-complete-next">{t('complete.topic.nextNone')}</p>
        )}
        <div className="u-tc__row">
          <button type="button" className="u-tc__btn" data-testid="topic-complete-review" onClick={p.onReview}>
            <RotateCcw size={16} aria-hidden="true" />
            <span>{t('complete.topic.review')}</span>
          </button>
          <button type="button" className="u-tc__btn" data-testid="topic-complete-path" onClick={p.onPath}>
            <Map size={16} aria-hidden="true" />
            <span>{t('complete.topic.path')}</span>
          </button>
        </div>
      </div>
    </section>
  );
}

function infoFor(doc: ProgressDoc, lessonId: string, lng: string): { next: NextTopicInfo | null } {
  const n = nextTopicAfter(doc, LESSONS, lessonId);
  const full = n ? getLesson(n.id) : undefined;
  return { next: n && full ? { id: n.id, num: n.num, title: localizeLesson(full, lng).title } : null };
}

/** Connected version: reads progress, the award record and the router. */
export function TopicComplete({ lesson }: { lesson: LessonV2 }) {
  const { t, lng } = useUstaadT();
  const { doc } = useProgressSnapshot();
  const state = useTopicCompletion();
  const reducedMotion = useReducedMotion();
  const navigate = useSafeNavigate();
  const mine = state.completion?.lessonId === lesson.id ? state.completion : null;
  // A new completion exists only while the award record says so; a review or a restore never has one.
  const review = !mine;
  const module = moduleStatus(doc, LESSONS, lesson.level);
  const { next } = infoFor(doc, lesson.id, lng);
  return (
    <TopicCompleteView
      lesson={lesson}
      title={localizeLesson(lesson, lng).title}
      review={review}
      xp={state.lessonId === lesson.id ? state.xp : 0}
      module={module}
      moduleTitle={getModule(lesson.level) ? t(`levels.${lesson.level}`) : ''}
      next={next}
      achievements={mine?.achievements ?? []}
      reducedMotion={reducedMotion}
      onNext={(id) => navigate(`/learn/${id}`)}
      onReview={() => {
        topicCompletion.markReviewed(lesson.id);
        lessonSession.goto(0);
      }}
      onPath={() => navigate('/learn')}
    />
  );
}
