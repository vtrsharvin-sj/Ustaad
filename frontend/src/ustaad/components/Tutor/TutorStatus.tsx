// Status strip under the header: where the learner is in the topic (step buttons), what they are doing right now
// (reading, building the circuit 2/3, writing code, running, answering) and whether the AI tutor is reachable.
import { memo } from 'react';
import type { LessonV2 } from '../../core/types';
import type { ActivityStatusKey } from '../../core/tutorActions';
import type { AiStatus } from '../../services/aiStatusStore';
import { useUstaadT } from '../../i18n/useUstaadT';

export interface TutorStatusProps {
  lesson: LessonV2 | null;
  step: number;
  finished: boolean;
  done?: readonly boolean[];
  activity: { key: ActivityStatusKey; done?: number; total?: number };
  ai: AiStatus;
  onGoto: (index: number) => void;
}

const KIND_VAR: Record<string, string> = {
  explain: 'var(--u-primary)',
  wire: 'var(--u-accent)',
  code: 'var(--u-success)',
  run: 'var(--u-xp)',
  quiz: 'var(--u-primary)',
};

export const TutorStatus = memo(function TutorStatus({ lesson, step, finished, done, activity, ai, onGoto }: TutorStatusProps) {
  const { t } = useUstaadT();
  const aiKey = ai.state === 'available' ? 'aiOnline' : ai.state === 'unknown' ? 'aiChecking' : 'aiOffline';
  const aiTone = ai.state === 'available' ? 'ok' : ai.state === 'unknown' ? 'wait' : 'off';
  return (
    <div className="u-tutor__status" role="group" aria-label={t('tutor.status.region')}>
      {lesson && (
        <nav className="u-tutor__steps" aria-label={t('tutor.stepsNav')} data-testid="step-progress">
          {lesson.steps.map((s, i) => (
            <button
              key={i}
              type="button"
              disabled={!finished && i > step && !!done && !done.slice(0, i).every(Boolean)}
              className="u-tutor__stepdot"
              aria-label={t('tutor.goToStep', { n: i + 1, heading: s.heading })}
              aria-current={i === step && !finished ? 'step' : undefined}
              title={s.heading}
              onClick={() => onGoto(i)}
            >
              <span
                className="u-tutor__stepbar"
                data-state={finished || i < step ? 'past' : i === step ? 'current' : 'future'}
                style={{ background: finished || i <= step ? KIND_VAR[s.type] : undefined }}
              />
            </button>
          ))}
        </nav>
      )}
      <div className="u-tutor__statusrow">
        {lesson && (
          <span className="ustaad-step-count u-tutor__stepcount">
            {finished ? t('tutor.status.done') : t('lesson.stepProgress', { current: step + 1, total: lesson.steps.length })}
          </span>
        )}
        <span className="u-tutor__activity" data-activity={activity.key} role="status">
          <span className="u-tutor__dot" aria-hidden="true" />
          {t(`tutor.status.${activity.key}`, { done: activity.done ?? 0, total: activity.total ?? 0 })}
        </span>
        <span className={`u-tutor__ai u-tutor__ai--${aiTone}`} data-testid="ai-pill">
          <span className="u-tutor__dot" aria-hidden="true" />
          {t(`tutor.status.${aiKey}`)}
        </span>
      </div>
    </div>
  );
});
