import { Link } from 'react-router-dom';
import { ArrowRight, Check, Circle, Lock, Play, Trophy } from 'lucide-react';
import { estimateMinutes } from '../../core/duration';
import type { LessonState } from '../../core/progression';
import type { LessonV2 } from '../../core/types';
import { Badge, ProgressBar } from '../../design/components';
import type { ProgressView } from '../../hooks/useProgress';
import { useUstaadT } from '../../i18n/useUstaadT';
import { LESSONS } from '../../lessons';
import { localizeLesson } from '../../lessons/localize';
import { getModule } from '../../lessons/modules';
import { EnglishMarker } from '../EnglishMarker';
import { preloadEditor } from './editorLinks';

export interface CurrentModuleProps {
  progress: ProgressView;
  /** Module number (internal name: level) to list. */
  module: number;
  /** Topic to highlight, usually the recommended one. */
  currentTopicId: string | null;
  lessons?: readonly LessonV2[];
}

const STATE_ICON: Record<LessonState, typeof Check> = {
  completed: Check,
  active: Play,
  available: Circle,
  locked: Lock,
};

function TopicRow({ lesson, state, current, progress }: { lesson: LessonV2; state: LessonState; current: boolean; progress: ProgressView }) {
  const { t, lng } = useUstaadT();
  const loc = localizeLesson(lesson, lng);
  const Icon = STATE_ICON[state];
  const required = progress.recommended && progress.recommended.lessonId;
  const statusText = state === 'locked' && required ? t('finishFirst', { num: Number(required.slice(1)) }) : t(`lesson.status.${state}`);
  const body = (
    <>
      <span className={`u-cm__state u-cm__state--${state}`} aria-hidden="true">
        <Icon size={state === 'active' ? 11 : 13} strokeWidth={state === 'completed' ? 3 : 2} {...(state === 'active' ? { fill: 'currentColor' } : {})} />
      </span>
      <span className="u-cm__text">
        <span className="u-cm__title">
          <span className="u-cm__num">{t('lesson.number', { num: lesson.num })}</span> {loc.title}
          {loc.fallback && <> <EnglishMarker /></>}
        </span>
        <span className="u-cm__sub">
          {lesson.isChallenge && (
            <Badge tone="xp" icon={<Trophy size={12} />}>{t('lesson.challenge')}</Badge>
          )}
          <span>{statusText}</span>
          <span aria-hidden="true">·</span>
          <span>{t('lesson.minutes', { min: estimateMinutes(lesson) })}</span>
        </span>
      </span>
      {state !== 'locked' && <ArrowRight size={16} className="u-cm__go" aria-hidden="true" />}
    </>
  );
  const cls = `u-cm__row u-cm__row--${state}${current ? ' u-cm__row--current' : ''}${lesson.isChallenge ? ' u-cm__row--assessment' : ''}`;
  if (state === 'locked') {
    return (
      <li>
        <div className={cls} aria-disabled="true" data-lesson-id={lesson.id}>{body}</div>
      </li>
    );
  }
  const rec = progress.recommended;
  const step = current && rec && rec.lessonId === lesson.id ? rec.step : 0;
  return (
    <li>
      <Link
        to={`/learn/${lesson.id}${step > 0 ? `?step=${step}` : ''}`}
        className={cls}
        data-lesson-id={lesson.id}
        aria-current={current ? 'step' : undefined}
        onPointerEnter={preloadEditor}
        onFocus={preloadEditor}
      >
        {body}
      </Link>
    </li>
  );
}

/**
 * The module the learner is working in: its topics in a compact grid with state icons, and the
 * module assessment as the last row. All states come from the progress view.
 */
export function CurrentModule({ progress, module, currentTopicId, lessons = LESSONS }: CurrentModuleProps) {
  const { t } = useUstaadT();
  const topics = lessons.filter((l) => l.level === module).sort((a, b) => a.num - b.num);
  const regular = topics.filter((l) => !l.isChallenge);
  const assessment = topics.filter((l) => l.isChallenge);
  const done = topics.filter((l) => progress.completed.has(l.id)).length;
  const info = getModule(module);
  const minutes = info?.durationMinutes;
  const headingId = 'u-cm-title';
  const row = (l: LessonV2) => (
    <TopicRow key={l.id} lesson={l} state={progress.lessonState(l)} current={l.id === currentTopicId} progress={progress} />
  );
  if (topics.length === 0) return null;
  return (
    <section className="u-cm" aria-labelledby={headingId}>
      <header className="u-cm__head">
        <div className="u-cm__heading">
          <span className="u-cm__eyebrow">{t('dashboard.currentModule.eyebrow')}</span>
          <h2 id={headingId} className="u-cm__h">{t('dashboard.currentLevel', { level: module, title: t(`levels.${module}`) })}</h2>
        </div>
        <div className="u-cm__side">
          <span className="u-cm__count">
            {t('dashboard.currentModule.progress', { done, total: topics.length })}
            {minutes ? <> · {t('lesson.minutes', { min: minutes })}</> : null}
          </span>
          <ProgressBar
            size="sm"
            value={done}
            max={topics.length}
            label={t('dashboard.currentModule.progress', { done, total: topics.length })}
            valueText={t('dashboard.currentModule.progress', { done, total: topics.length })}
            className="u-cm__bar"
          />
        </div>
      </header>
      <ul className="u-cm__grid">{regular.map(row)}</ul>
      {assessment.length > 0 && <ul className="u-cm__assess">{assessment.map(row)}</ul>}
    </section>
  );
}
