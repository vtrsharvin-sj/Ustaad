import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { ErrorCard, ProgressBar, Skeleton } from '../design/components';
import { Roadmap } from '../components/Roadmap/Roadmap';
import { LessonCardSkeleton } from '../components/LessonCard/LessonCard';
import { useProgress, type ProgressView } from '../hooks/useProgress';
import { useUstaadT } from '../i18n/useUstaadT';
import { progressStore } from '../services/progressStore';
import './LearningPath.css';

/** /learn: every level and lesson, with unlock guidance and the recommended lesson highlighted. */
export function LearningPath() {
  const { t } = useUstaadT();
  useDocumentTitle(t('nav.learningPath'));
  return <LearningPathView progress={useProgress()} />;
}

/** The page for a given progress view. Split out so tests can render each state. */
export function LearningPathView({ progress }: { progress: ProgressView }) {
  const { t } = useUstaadT();
  const { lessonsCompleted, totalLessons } = progress.stats;

  if (progress.loading) {
    return (
      <div className="u-lp" role="status" aria-busy="true">
        <Skeleton height={36} width="40%" />
        <Skeleton height={20} width="70%" />
        <div className="u-lp__skel-cards">
          {[0, 1, 2].map((i) => <LessonCardSkeleton key={i} />)}
        </div>
      </div>
    );
  }
  if (progress.error) {
    return (
      <div className="u-lp">
        <ErrorCard title={t('dashboard.errorTitle')} message={progress.error} onRetry={() => void progressStore.retry()} />
      </div>
    );
  }
  return (
    <div className="u-lp">
      <header className="u-lp__head">
        <div className="u-lp__intro">
          <h1 className="u-lp__title">{t('path.title')}</h1>
          <p className="u-lp__lead">{t('path.lead')}</p>
        </div>
        <div className="u-lp__overall">
          <span className="u-lp__overall-text">{t('path.overall', { done: lessonsCompleted, total: totalLessons })}</span>
          <ProgressBar
            tone="accent"
            value={lessonsCompleted}
            max={Math.max(totalLessons, 1)}
            label={t('dashboard.stats.course')}
            valueText={t('path.overall', { done: lessonsCompleted, total: totalLessons })}
          />
        </div>
      </header>
      <Roadmap progress={progress} variant="full" />
    </div>
  );
}
