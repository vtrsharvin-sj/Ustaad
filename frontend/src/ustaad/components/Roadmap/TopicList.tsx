import { Link } from 'react-router-dom';
import { Check, Circle, Lock, Play, Trophy } from 'lucide-react';
import { estimateMinutes } from '../../core/duration';
import type { LessonState } from '../../core/progression';
import type { LessonV2 } from '../../core/types';
import { useUstaadT } from '../../i18n/useUstaadT';
import { useLocalizedLesson } from '../../lessons/localize';
import { EnglishMarker } from '../EnglishMarker';

/** Where a topic sits for the learner. "current" is the recommended or in-progress topic. */
export type TopicStatus = 'completed' | 'current' | 'available' | 'locked';

export function topicStatus(state: LessonState, isRecommended: boolean): TopicStatus {
  if (state === 'completed') return 'completed';
  if (state === 'locked') return 'locked';
  return state === 'active' || isRecommended ? 'current' : 'available';
}

const ICON = { completed: Check, current: Play, available: Circle, locked: Lock } as const;

export interface TopicRowProps {
  lesson: LessonV2;
  state: LessonState;
  isRecommended: boolean;
  /** Saved step to resume at (0-based), for the current topic. */
  resumeStep?: number;
}

function TopicRow({ lesson, state, isRecommended, resumeStep }: TopicRowProps) {
  const { t } = useUstaadT();
  const loc = useLocalizedLesson(lesson);
  const status = topicStatus(state, isRecommended);
  const Icon = ICON[status];
  const locked = status === 'locked';
  const step = status === 'current' ? Math.max(Math.trunc(resumeStep ?? 0), 0) : 0;
  const statusText = t(`path.mod.state.${status}`);
  const body = (
    <>
      <span className="u-tl__num">{lesson.num}</span>
      <span className="u-tl__main">
        <span className="u-tl__title">{loc.title}</span>
        {lesson.isChallenge && (
          <span className="u-tl__assess"><Trophy size={13} aria-hidden="true" />{t('path.mod.assessment')}</span>
        )}
        {loc.fallback && <EnglishMarker />}
      </span>
      <span className="u-tl__min">{t('lesson.minutes', { min: estimateMinutes(lesson) })}</span>
      <span className="u-tl__state">
        <Icon size={14} strokeWidth={status === 'completed' ? 3 : 2} aria-hidden="true" />
        {statusText}
      </span>
    </>
  );
  return (
    <li
      className={`u-tl__row u-tl__row--${status}${lesson.isChallenge ? ' u-tl__row--assessment' : ''}`}
      data-topic-id={lesson.id}
      data-status={status}
      data-recommended={isRecommended ? 'true' : undefined}
    >
      {locked ? (
        <div className="u-tl__link" role="group" aria-disabled="true" aria-label={t('path.mod.lockedTopic', { num: lesson.num, title: loc.title })}>
          {body}
        </div>
      ) : (
        // The visible text (number, title, minutes, status) is the accessible name, so speech-input users can say what they see.
        <Link className="u-tl__link" to={`/learn/${lesson.id}?step=${step}`} title={t('path.mod.open', { num: lesson.num, title: loc.title })}>
          {body}
        </Link>
      )}
    </li>
  );
}

export interface TopicListProps {
  id?: string;
  moduleNumber: number;
  lessons: readonly LessonV2[];
  lessonState: (lesson: LessonV2) => LessonState;
  recommendedId: string | null;
  recommendedStep: number;
}

/** Compact rows for the topics of one module. Unlocked topics link to the lesson; locked ones never do. */
export function TopicList({ id, moduleNumber, lessons, lessonState, recommendedId, recommendedStep }: TopicListProps) {
  const { t } = useUstaadT();
  return (
    <ol id={id} className="u-tl" aria-label={t('path.mod.topicsHeading', { n: moduleNumber })}>
      {lessons.map((l) => (
        <TopicRow
          key={l.id}
          lesson={l}
          state={lessonState(l)}
          isRecommended={l.id === recommendedId}
          resumeStep={l.id === recommendedId ? recommendedStep : undefined}
        />
      ))}
    </ol>
  );
}
