import { projectUrl } from '../../routes';
import { Link } from 'react-router-dom';
import { ArrowRight, FolderOpen } from 'lucide-react';
import { Card, EmptyState, ErrorCard, Skeleton } from '../../design/components';
import { Illustration } from '../../design/illustrations';
import type { IllustrationId } from '../../core/types';
import { useRecentProjects } from '../../hooks/useRecentProjects';
import { useUstaadT } from '../../i18n/useUstaadT';
import { isShellPath } from '../../routes';
import type { ProjectDoc } from '../../services/storage/types';
import { BOARD_NAMES } from './editorLinks';
import './RecentProjects.css';

export const BOARD_ART: Record<string, IllustrationId> = {
  'arduino-uno': 'uno',
  'arduino-nano': 'nano-mega',
  'arduino-mega': 'nano-mega',
  esp32: 'esp32',
};

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 31536000],
  ['month', 2592000],
  ['day', 86400],
  ['hour', 3600],
  ['minute', 60],
];

/** "3 hours ago" in the active language. Exported for tests. */
export function relativeTime(iso: string, lng: string, now = Date.now()): string {
  const diffSec = Math.round((Date.parse(iso) - now) / 1000);
  const rtf = new Intl.RelativeTimeFormat(lng, { numeric: 'auto' });
  const abs = Math.abs(diffSec);
  for (const [unit, secs] of UNITS) {
    if (abs >= secs) return rtf.format(Math.round(diffSec / secs), unit);
  }
  return rtf.format(0, 'second');
}

function ProjectCard({ project }: { project: ProjectDoc }) {
  const { t, lng } = useUstaadT();
  const board = BOARD_NAMES[project.board as keyof typeof BOARD_NAMES] ?? project.board;
  const edited = t('dashboard.recent.edited', { when: relativeTime(project.updatedAt, lng) });
  const body = (
    <>
      <div className="u-recent__thumb">
        {project.thumbnail ? (
          <img src={project.thumbnail} alt="" loading="lazy" />
        ) : (
          <Illustration id={BOARD_ART[project.board] ?? 'uno'} />
        )}
      </div>
      <div className="u-recent__info">
        <h3 className="u-recent__name">{project.name}</h3>
        <p className="u-recent__meta">
          <span>{board}</span>
          <span aria-hidden="true">·</span>
          <time dateTime={project.updatedAt}>{edited}</time>
        </p>
      </div>
    </>
  );
  return (
    <Card as={Link} to={projectUrl(project.id)} interactive padding="none" className="u-recent__card">
      {body}
    </Card>
  );
}

/** Dashboard section listing the learner's 3 most recently edited projects. Real projects only. */
export function RecentProjects() {
  const { t } = useUstaadT();
  const { projects, loading, error, retry } = useRecentProjects(3);
  const hasList = isShellPath('/projects');

  return (
    <section className="u-recent" aria-labelledby="u-recent-title">
      <div className="u-recent__head">
        <h2 id="u-recent-title" className="u-recent__title">{t('dashboard.recent.title')}</h2>
        {hasList && projects.length > 0 && (
          <Link to="/projects" className="u-recent__all">
            {t('dashboard.viewAll')} <ArrowRight size={14} aria-hidden="true" />
          </Link>
        )}
      </div>
      {loading ? (
        <div className="u-recent__grid" role="status" aria-busy="true" aria-label={t('common.loading')}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={176} className="u-recent__skel" />
          ))}
        </div>
      ) : error ? (
        <ErrorCard title={t('dashboard.recent.errorTitle')} message={error} onRetry={retry} />
      ) : projects.length === 0 ? (
        <EmptyState
          illustration={<FolderOpen size={32} />}
          title={t('dashboard.recent.emptyTitle')}
          body={t('dashboard.recent.emptyBody')}
          action={
            isShellPath('/playground') ? (
              <Link to="/playground" className="uc uc-btn uc-btn--secondary">
                {t('nav.playground')}
              </Link>
            ) : (
              <Link to="/editor" className="uc uc-btn uc-btn--secondary">
                {t('dashboard.recent.openSimulator')}
              </Link>
            )
          }
        />
      ) : (
        <ul className="u-recent__grid">
          {projects.map((p) => (
            <li key={p.id}>
              <ProjectCard project={p} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
