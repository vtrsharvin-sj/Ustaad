import { useId } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, ChevronDown, CircleCheck, Circle, Clock, ListChecks, Lock, Play, RotateCcw, Sparkles, Trophy } from 'lucide-react';
import { Badge, ProgressRing } from '../../design/components';
import { Illustration } from '../../design/illustrations';
import { LESSONS_PER_LEVEL_REQUIRED } from '../../core/progression';
import type { LessonV2 } from '../../core/types';
import type { ProgressView } from '../../hooks/useProgress';
import { useUstaadT } from '../../i18n/useUstaadT';
import { getLesson } from '../../lessons';
import type { ModuleInfo } from '../../lessons/modules';
import { unlockText } from '../LessonCard/unlockText';
import type { LevelStatus } from './LevelSection';
import { QuickReview } from './QuickReview';
import { TopicList } from './TopicList';

export type AssessmentStatus = 'notStarted' | 'available' | 'passed';

/** Passed = assessment topic completed. Available = the topic can be opened. Otherwise not started (module locked). */
export function assessmentStatus(module: ModuleInfo, progress: ProgressView, lessons: readonly LessonV2[]): AssessmentStatus {
  if (progress.completed.has(module.assessmentTopicId)) return 'passed';
  const topic = lessons.find((l) => l.id === module.assessmentTopicId);
  if (!topic || progress.lessonState(topic) === 'locked') return 'notStarted';
  return 'available';
}

export interface ModuleCardProps {
  module: ModuleInfo;
  /** The module's topics, sorted by number. */
  lessons: readonly LessonV2[];
  progress: ProgressView;
  status: LevelStatus;
  recommendedId: string | null;
  recommendedStep: number;
  expanded: boolean;
  onToggle: () => void;
  headingLevel?: 2 | 3;
}

/** Overview of one module: purpose, build goal, skills, progress, assessment status and its topic list. */
export function ModuleCard({
  module, lessons, progress, status, recommendedId, recommendedStep, expanded, onToggle, headingLevel = 2,
}: ModuleCardProps) {
  const { t } = useUstaadT();
  const uid = useId();
  const headingId = `${uid}-h`;
  const bodyId = `${uid}-topics`;
  const Heading = `h${headingLevel}` as 'h2' | 'h3';
  const n = module.number;
  const title = t(module.titleKey);
  const total = lessons.length;
  const done = lessons.filter((l) => progress.completed.has(l.id)).length;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  const locked = status === 'locked';
  const assess = assessmentStatus(module, progress, lessons);

  // Where the action goes: the recommended topic if it is in this module, else the first unfinished
  // topic that is open, else (all done) the first topic for review.
  const recHere = recommendedId !== null && lessons.some((l) => l.id === recommendedId);
  const firstOpen = lessons.find((l) => !progress.completed.has(l.id) && progress.lessonState(l) !== 'locked');
  const target = recHere ? lessons.find((l) => l.id === recommendedId)! : firstOpen ?? lessons[0];
  const targetStep = recHere ? Math.max(recommendedStep, 0) : 0;
  const actionKind: 'start' | 'continue' | 'review' = status === 'completed' ? 'review' : done > 0 || (recHere && targetStep > 0) ? 'continue' : 'start';
  const actionText = t(`path.mod.${actionKind}`);
  const ActionIcon = actionKind === 'review' ? RotateCcw : actionKind === 'continue' ? Play : ArrowRight;

  const req = locked ? progress.unlockRequirements(n) : null;
  const guidance = req ? unlockText(t, req) : null;
  const challengeNum = req?.challengeLessonId ? getLesson(req.challengeLessonId)?.num : undefined;
  const lessonsDone = req ? Math.min(LESSONS_PER_LEVEL_REQUIRED, LESSONS_PER_LEVEL_REQUIRED - req.lessonsNeeded) : 0;

  const statusBadge =
    status === 'completed' ? <Badge tone="success" icon={<Check size={14} strokeWidth={2.5} />}>{t('path.state.completed')}</Badge>
    : status === 'current' ? <Badge tone="primary" icon={<Sparkles size={13} />}>{t('path.state.current')}</Badge>
    : status === 'locked' ? <Badge tone="neutral" icon={<Lock size={13} />}>{t('path.state.locked')}</Badge>
    : <Badge tone="neutral">{t('path.state.unlocked')}</Badge>;
  const assessText = t(`path.mod.assess.${assess}`);

  return (
    <section
      id={`level-${n}`}
      className={`u-mc u-rm__level--${status}`}
      data-level={n}
      data-status={status}
      data-assessment={assess}
      aria-labelledby={headingId}
    >
      <div className="u-mc__top">
        <div className="u-mc__art" aria-hidden="true">
          <Illustration id={module.illustration} size={96} />
        </div>
        <div className="u-mc__titles">
          <div className="u-mc__eyebrow">
            <span className="u-mc__num">{t('path.mod.label', { n })}</span>
            {statusBadge}
          </div>
          <Heading id={headingId} className="u-mc__title" tabIndex={-1}>{title}</Heading>
          <p className="u-mc__build">
            <span className="u-mc__build-label">{t('path.mod.build')}</span>{' '}
            {t(`${module.i18nPrefix}.build`)}
          </p>
        </div>
        <ProgressRing
          className="u-mc__ring"
          size={72}
          stroke={7}
          tone={status === 'completed' ? 'success' : 'accent'}
          value={done}
          max={Math.max(total, 1)}
          label={t('path.progressLabel', { level: n })}
          valueText={t('path.progressText', { done, total })}
        >
          <span className="u-mc__pct">{pct}%</span>
        </ProgressRing>
      </div>

      <ul className="u-mc__skills" aria-label={t('path.mod.skills')}>
        {module.skills.map((s) => (
          <li key={s}><Badge tone="neutral">{t(`skills.${s}`)}</Badge></li>
        ))}
      </ul>

      <ul className="u-mc__facts">
        <li><ListChecks size={15} aria-hidden="true" />{t('path.mod.topics', { count: total })}</li>
        <li><Clock size={15} aria-hidden="true" />{t('lesson.minutes', { min: module.durationMinutes })}</li>
        <li><CircleCheck size={15} aria-hidden="true" />{t('path.mod.complete', { pct })}</li>
        <li className={`u-mc__assess u-mc__assess--${assess}`} data-assessment-status={assess}>
          <Trophy size={15} aria-hidden="true" />
          <span>{t('path.mod.assessmentStatus', { status: assessText })}</span>
        </li>
      </ul>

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

      <div className="u-mc__actions">
        {!locked && target && (
          <Link
            to={`/learn/${target.id}?step=${targetStep}`}
            className={`uc uc-btn ${actionKind === 'review' ? 'uc-btn--secondary' : 'uc-btn--primary'} u-mc__cta`}
            aria-label={t('path.mod.actionLabel', { action: actionText, n, title })}
          >
            <span className="uc-btn__icon" aria-hidden="true"><ActionIcon size={16} /></span>
            <span>{actionText}</span>
          </Link>
        )}
        {!locked && done > 0 && (
          <QuickReview lessons={lessons} progress={progress} moduleNumber={n}
            resumeTo={recHere && target ? `/learn/${target.id}?step=${targetStep}` : undefined} />
        )}
        <button
          type="button"
          className="u-mc__toggle"
          aria-expanded={expanded}
          aria-controls={bodyId}
          onClick={onToggle}
        >
          <span>{t(expanded ? 'path.collapse' : 'path.expand', { level: n })}</span>
          <ChevronDown size={18} aria-hidden="true" className="u-mc__chev" />
        </button>
      </div>

      <div id={bodyId} className="u-mc__body" hidden={!expanded}>
        <TopicList
          moduleNumber={n}
          lessons={lessons}
          lessonState={(l) => progress.lessonState(l)}
          recommendedId={recommendedId}
          recommendedStep={recommendedStep}
        />
      </div>
    </section>
  );
}
