import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useUstaadT } from '../../i18n/useUstaadT';
import { localizeLesson } from '../../lessons/localize';
import { moduleOfTopic } from '../../lessons/modules';
import type { LessonV2 } from '../../core/types';

export interface BreadcrumbProps {
  lesson: LessonV2 | null;
  /** Two-line variant for phones: "Module n › Topic n" above the topic title. */
  compact?: boolean;
}

/** "Module 1 › Topic 2 › Wire LED to 5V", localised. The module links to its place on the learning path. */
export function Breadcrumb({ lesson, compact }: BreadcrumbProps) {
  const { t, lng } = useUstaadT();
  if (!lesson) {
    return (
      <div className="u-crumb u-crumb--empty">
        <span className="u-crumb__title">{t('workspace.untitled')}</span>
      </div>
    );
  }
  const title = localizeLesson(lesson, lng).title;
  const mod = moduleOfTopic(lesson.id);
  const n = mod?.number ?? lesson.level;
  const moduleText = t('dashboard.modules.label', { n });
  const topicText = t('lesson.number', { num: lesson.num });
  const moduleTitle = t(`levels.${n}`);
  const moduleLabel = t('workspace.moduleLink', { n, title: moduleTitle });

  return (
    <nav className={`u-crumb${compact ? ' u-crumb--compact' : ''}`} aria-label={t('workspace.breadcrumb')}>
      <ol className="u-crumb__list">
        <li className="u-crumb__item">
          <Link to={`/learn#level-${n}`} className="u-crumb__link" aria-label={moduleLabel} title={moduleTitle}>
            {moduleText}
          </Link>
        </li>
        <li className="u-crumb__item">
          <ChevronRight size={14} className="u-crumb__sep" aria-hidden="true" />
          <span className="u-crumb__topic">{topicText}</span>
        </li>
        <li className="u-crumb__item u-crumb__item--current">
          <ChevronRight size={14} className="u-crumb__sep" aria-hidden="true" />
          <span className="u-crumb__title" aria-current="page" title={title}>{title}</span>
        </li>
      </ol>
    </nav>
  );
}
