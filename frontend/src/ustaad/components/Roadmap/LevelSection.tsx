import { useEffect, useId, useRef } from 'react';
import { Check, ChevronDown, ChevronLeft, ChevronRight, Circle, CircleCheck, Lock, Sparkles, Trophy } from 'lucide-react';
import { Badge, IconButton, ProgressBar } from '../../design/components';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import type { ProgressView } from '../../hooks/useProgress';
import { useUstaadT } from '../../i18n/useUstaadT';
import { getLesson } from '../../lessons';
import type { LessonV2 } from '../../core/types';
import { LessonCard } from '../LessonCard/LessonCard';
import { unlockText } from '../LessonCard/unlockText';
import { LESSONS_PER_LEVEL_REQUIRED } from '../../core/progression';

/** Where a level sits on the path. Each state has its own icon and label, so colour is never the only cue. */
export type LevelStatus = 'completed' | 'current' | 'unlocked' | 'locked';

export interface LevelSectionProps {
  level: number;
  lessons: readonly LessonV2[];
  progress: ProgressView;
  status: LevelStatus;
  /** Last level on the path: no trace leaves its node. */
  isLast: boolean;
  recommendedId: string | null;
  /** Saved step for the recommended lesson, used by its Resume link. */
  recommendedStep: number;
  /** Lessons are listed (true) or hidden behind the header (false). Ignored when `summary`. */
  expanded: boolean;
  /** Present when the learner can collapse the level. */
  onToggle?: () => void;
  /** How the lesson cards are laid out. */
  layout: 'grid' | 'scroll';
  /** Header and unlock guidance only, with no lesson cards (next-level preview). */
  summary?: boolean;
  headingLevel?: 2 | 3;
  /** Extra eyebrow above the title, for example "Next level". */
  eyebrow?: string;
}

const NODE_ICON: Record<LevelStatus, typeof Check> = {
  completed: Check,
  current: Sparkles,
  unlocked: Circle,
  locked: Lock,
};

function LevelBadge({ status }: { status: LevelStatus }) {
  const { t } = useUstaadT();
  const label = t(`path.state.${status}`);
  if (status === 'completed') return <Badge tone="success" icon={<Check size={14} strokeWidth={2.5} />}>{label}</Badge>;
  if (status === 'current') return <Badge tone="primary" icon={<Sparkles size={13} />}>{label}</Badge>;
  if (status === 'locked') return <Badge tone="neutral" icon={<Lock size={13} />}>{label}</Badge>;
  return <Badge tone="neutral">{label}</Badge>;
}

/** One level of the path: a trace node, a header with progress, unlock guidance and the lesson cards. */
export function LevelSection({
  level, lessons, progress, status, isLast, recommendedId, recommendedStep,
  expanded, onToggle, layout, summary, headingLevel = 2, eyebrow,
}: LevelSectionProps) {
  const { t } = useUstaadT();
  const reduced = useReducedMotion();
  const uid = useId();
  const headingId = `${uid}-h`;
  const bodyId = `${uid}-body`;
  const listRef = useRef<HTMLUListElement>(null);
  const Heading = `h${headingLevel}` as 'h2' | 'h3';

  const total = lessons.length;
  const done = lessons.filter((l) => progress.completed.has(l.id)).length;
  const fill = total > 0 ? Math.round((done / total) * 100) : 0;
  const title = t(`levels.${level}`);
  const challenge = lessons.find((l) => l.isChallenge);
  const locked = status === 'locked';
  const NodeIcon = NODE_ICON[status];

  const req = locked ? progress.unlockRequirements(level) : null;
  const base = req ? unlockText(t, req) : null;
  const challengeNum = req?.challengeLessonId ? getLesson(req.challengeLessonId)?.num : undefined;
  const guidance = base;
  const lessonsDone = req ? Math.min(LESSONS_PER_LEVEL_REQUIRED, LESSONS_PER_LEVEL_REQUIRED - req.lessonsNeeded) : 0;

  const scrollBy = (dir: -1 | 1) => {
    const el = listRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(el.clientWidth * 0.8, 240), behavior: reduced ? 'auto' : 'smooth' });
  };

  const showBody = !summary && expanded;

  // When the cards scroll sideways, start the row at the recommended lesson so it is not hidden off-screen.
  // Only this row's own scroll position changes; the page does not move.
  useEffect(() => {
    const list = listRef.current;
    if (!list || !showBody || !recommendedId || list.scrollWidth <= list.clientWidth) return;
    const item = list.querySelector<HTMLElement>('[data-recommended="true"]');
    if (!item) return;
    list.scrollLeft += item.getBoundingClientRect().left - list.getBoundingClientRect().left - 8;
  }, [showBody, recommendedId, layout]);

  return (
    <section
      id={`level-${level}`}
      className={`u-rm__level u-rm__level--${status}${summary ? ' u-rm__level--summary' : ''}`}
      data-level={level}
      data-status={status}
      aria-labelledby={headingId}
      style={{ ['--rm-fill' as string]: `${fill}%` }}
    >
      <div className="u-rm__rail" aria-hidden="true">
        <span className="u-rm__node">
          <span className="u-rm__node-num">{level}</span>
          {status !== 'unlocked' && (
            <span className="u-rm__node-mark"><NodeIcon size={12} strokeWidth={3} /></span>
          )}
        </span>
        {!isLast && <span className="u-rm__trace" />}
      </div>

      <div className="u-rm__main">
        <header className="u-rm__head">
          <div className="u-rm__titles">
            {eyebrow && <span className="u-rm__eyebrow">{eyebrow}</span>}
            <Heading id={headingId} className="u-rm__title" tabIndex={-1}>
              {t('dashboard.currentLevel', { level, title })}
            </Heading>
            <div className="u-rm__chips">
              <LevelBadge status={status} />
              {challenge && (
                <Badge tone="xp" icon={<Trophy size={13} />}>{t('path.challenge', { num: challenge.num })}</Badge>
              )}
            </div>
          </div>
          <div className="u-rm__meter">
            <div className="u-rm__count" aria-hidden="true">
              <strong>{done}</strong><span> / {total}</span>
            </div>
            <ProgressBar
              size="sm"
              tone={status === 'completed' ? 'success' : 'accent'}
              value={done}
              max={Math.max(total, 1)}
              label={t('path.progressLabel', { level })}
              valueText={t('path.progressText', { done, total })}
            />
          </div>
          {onToggle && !summary && (
            <IconButton
              label={t(expanded ? 'path.collapse' : 'path.expand', { level })}
              icon={<ChevronDown size={20} className="u-rm__chev" />}
              onClick={onToggle}
              aria-expanded={expanded}
              aria-controls={bodyId}
              className={`u-rm__toggle${expanded ? ' is-open' : ''}`}
            />
          )}
        </header>

        {locked && guidance && (
          <div className="u-rm__lock" role="note">
            <Lock size={18} aria-hidden="true" className="u-rm__lock-icon" />
            <div className="u-rm__lock-body">
              <p className="u-rm__lock-title">{t('path.requirement.title')}</p>
              <p className="u-rm__lock-text">{guidance}</p>
              {req && req.prevLevel !== null && (
                <ul className="u-rm__reqs">
                  <li className={lessonsDone >= LESSONS_PER_LEVEL_REQUIRED ? 'is-done' : ''}>
                    {lessonsDone >= LESSONS_PER_LEVEL_REQUIRED ? <CircleCheck size={15} aria-hidden="true" /> : <Circle size={15} aria-hidden="true" />}
                    <span>{t('path.requirement.lessons', { done: lessonsDone, total: LESSONS_PER_LEVEL_REQUIRED, level: req.prevLevel })}</span>
                  </li>
                  {challengeNum !== undefined && (
                    <li className={req.challengeDone ? 'is-done' : ''}>
                      {req.challengeDone ? <CircleCheck size={15} aria-hidden="true" /> : <Circle size={15} aria-hidden="true" />}
                      <span>{t('path.requirement.challenge', { level: req.prevLevel, num: challengeNum })}</span>
                      <span className="u-rm__req-state">{t(req.challengeDone ? 'path.requirement.done' : 'path.requirement.todo')}</span>
                    </li>
                  )}
                </ul>
              )}
            </div>
          </div>
        )}

        {!summary && (
          <div id={bodyId} className="u-rm__body" hidden={!showBody}>
            <div className={`u-rm__scroller u-rm__scroller--${layout}`}>
              {layout === 'scroll' && (
                <div className="u-rm__arrows">
                  <IconButton label={t('path.scrollLeft')} icon={<ChevronLeft size={18} />} variant="secondary" onClick={() => scrollBy(-1)} />
                  <IconButton label={t('path.scrollRight')} icon={<ChevronRight size={18} />} variant="secondary" onClick={() => scrollBy(1)} />
                </div>
              )}
              <ul
                ref={listRef}
                className={`u-rm__cards u-rm__cards--${layout}`}
                aria-label={t('path.lessonsIn', { level })}
                // The list scrolls sideways, so keyboard users must be able to focus it.
                tabIndex={layout === 'scroll' ? 0 : undefined}
              >
                {lessons.map((lesson) => {
                  const rec = lesson.id === recommendedId;
                  return (
                    <li
                      key={lesson.id}
                      className={`u-rm__item${rec ? ' is-recommended' : ''}`}
                      data-recommended={rec ? 'true' : undefined}
                      data-lesson-id={lesson.id}
                    >
                      {rec && (
                        <span className="u-rm__rec-tag">
                          <Sparkles size={13} aria-hidden="true" />
                          {t('path.recommended')}
                        </span>
                      )}
                      <LessonCard
                        lesson={lesson}
                        state={progress.lessonState(lesson)}
                        resumeStep={rec ? recommendedStep : undefined}
                        unlockInfo={null}
                        headingLevel={headingLevel === 2 ? 3 : 4}
                      />
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
