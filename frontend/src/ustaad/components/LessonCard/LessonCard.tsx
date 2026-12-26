import React, { useId } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Clock, ListChecks, Lock, Play, RotateCcw, Trophy } from 'lucide-react';
import { Badge, Card, ProgressBar, Skeleton } from '../../design/components';
import { Illustration } from '../../design/illustrations';
import { estimateMinutes } from '../../core/duration';
import type { LessonState, UnlockRequirements } from '../../core/progression';
import type { LessonV2 } from '../../core/types';
import { useUstaadT } from '../../i18n/useUstaadT';
import { useLocalizedLesson } from '../../lessons/localize';
import { EnglishMarker } from '../EnglishMarker';
import { unlockText } from './unlockText';
import './lessonCard.css';

/** The lesson fields the card reads. LessonV2 satisfies it. */
export type CardLesson = Pick<
  LessonV2,
  'id' | 'num' | 'level' | 'board' | 'title' | 'tagline' | 'steps' | 'difficulty' | 'illustration' | 'isChallenge'
>;

export interface LessonCardProps {
  lesson: CardLesson;
  state: LessonState;
  /** Saved 0-based step for an active lesson. */
  resumeStep?: number;
  /** Remaining unlock conditions, for locked lessons (from unlockRequirements). */
  unlockInfo?: UnlockRequirements | null;
  /** Heading level of the title. Default 3. */
  headingLevel?: 2 | 3 | 4;
  className?: string;
}

/** Short board labels. Product names, so they are not translated. */
export const BOARD_SHORT: Record<LessonV2['board'], string> = {
  'arduino-uno': 'Uno',
  'arduino-nano': 'Nano',
  'arduino-mega': 'Mega',
  esp32: 'ESP32',
  'raspberry-pi-pico': 'Pico',
};

export const LessonCard: React.FC<LessonCardProps> = ({
  lesson, state, resumeStep, unlockInfo, headingLevel = 3, className,
}) => {
  const { t } = useUstaadT();
  const loc = useLocalizedLesson(lesson);
  const uid = useId();
  const titleId = `${uid}-title`;
  const condId = `${uid}-cond`;
  const total = lesson.steps.length;
  const locked = state === 'locked';
  const step = state === 'active' ? Math.min(Math.max(Math.trunc(resumeStep ?? 0), 0), Math.max(total - 1, 0)) : 0;
  const Heading = `h${headingLevel}` as 'h2' | 'h3' | 'h4';
  const condition = locked ? unlockText(t, unlockInfo) ?? t('lesson.status.locked') : null;

  const actionKey = state === 'completed' ? 'review' : state === 'active' ? 'resume' : 'start';
  const actionText = t(`lesson.action.${actionKey}`);
  const ActionIcon = state === 'completed' ? RotateCcw : state === 'active' ? Play : ArrowRight;

  const status =
    state === 'completed' ? (
      <Badge tone="success" icon={<Check size={14} strokeWidth={2.5} />}>{t('lesson.status.completed')}</Badge>
    ) : state === 'active' ? (
      <Badge tone="primary" icon={<Play size={12} fill="currentColor" />}>{t('lesson.status.active')}</Badge>
    ) : state === 'locked' ? (
      <Badge tone="neutral" icon={<Lock size={13} />}>{t('lesson.status.locked')}</Badge>
    ) : (
      <Badge tone="neutral">{t('lesson.status.available')}</Badge>
    );

  const lockedProps = locked
    ? ({ role: 'group', 'aria-disabled': true, 'aria-describedby': condId, 'aria-labelledby': titleId } as const)
    : { 'aria-labelledby': titleId };

  return (
    <Card
      as="article"
      padding="none"
      interactive={!locked}
      className={['ulc', `ulc--${state}`, className].filter(Boolean).join(' ')}
      data-state={state}
      data-lesson-id={lesson.id}
      {...lockedProps}
    >
      <div className="ulc__top">
        <div className="ulc__art" aria-hidden="true">
          <Illustration id={lesson.illustration} size={64} />
        </div>
        <div className="ulc__status">{status}</div>
      </div>

      <div className="ulc__meta">
        <span className="ulc__num" title={t('lesson.number', { num: lesson.num })}>T{lesson.num}</span>
        <Badge tone="neutral" title={t('lesson.board', { board: BOARD_SHORT[lesson.board] })}>{BOARD_SHORT[lesson.board]}</Badge>
        <span className="ulc__diff">{t(`lesson.difficulty.${lesson.difficulty}`)}</span>
        {lesson.isChallenge && (
          <Badge tone="xp" icon={<Trophy size={13} />}>{t('lesson.challenge')}</Badge>
        )}
      </div>

      <Heading id={titleId} className="ulc__title">{loc.title}</Heading>
      <p className="ulc__tagline">{loc.tagline}</p>
      {loc.fallback && <EnglishMarker className="ulc__english" />}

      {state === 'active' && (
        <ProgressBar
          size="sm"
          value={step + 1}
          max={Math.max(total, 1)}
          label={t('lesson.stepProgress', { current: step + 1, total })}
          valueText={t('lesson.stepProgress', { current: step + 1, total })}
          className="ulc__progress"
        />
      )}

      <div className="ulc__foot">
        <div className="ulc__facts">
          <span className="ulc__fact"><Clock size={14} aria-hidden="true" />{t('lesson.minutes', { min: estimateMinutes(lesson) })}</span>
          <span className="ulc__fact"><ListChecks size={14} aria-hidden="true" />{t('lesson.steps', { count: total })}</span>
        </div>
        {locked ? (
          <p id={condId} className="ulc__lock">
            <Lock size={14} aria-hidden="true" />
            <span>{condition}</span>
          </p>
        ) : (
          <Link
            to={`/learn/${lesson.id}?step=${step}`}
            className={`uc uc-btn ${state === 'completed' ? 'uc-btn--secondary' : 'uc-btn--primary'} ulc__action`}
            aria-label={t('lesson.actionLabel', { action: actionText, title: loc.title })}
          >
            <span className="uc-btn__icon" aria-hidden="true"><ActionIcon size={16} /></span>
            <span>{actionText}</span>
            {state === 'active' && (
              <span className="ulc__step">{t('lesson.stepProgress', { current: step + 1, total })}</span>
            )}
          </Link>
        )}
      </div>
    </Card>
  );
};

/** Loading placeholder with the same footprint as a card. */
export const LessonCardSkeleton: React.FC<{ className?: string }> = ({ className }) => (
  <Card padding="none" className={['ulc', 'ulc--skeleton', className].filter(Boolean).join(' ')} aria-hidden="true">
    <div className="ulc__top">
      <Skeleton width={72} height={72} style={{ borderRadius: 'var(--u-radius)' }} />
      <Skeleton width={72} height={24} />
    </div>
    <Skeleton variant="text" width="45%" height={14} />
    <Skeleton variant="text" width="75%" height={20} />
    <Skeleton variant="text" />
    <Skeleton variant="text" width="85%" />
    <div className="ulc__foot">
      <Skeleton variant="text" width="50%" height={14} />
      <Skeleton height={40} style={{ borderRadius: 'var(--u-radius)' }} />
    </div>
  </Card>
);
