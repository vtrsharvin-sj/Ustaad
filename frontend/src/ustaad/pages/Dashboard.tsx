import { QuickReview } from '../components/Dashboard/QuickReview';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Hero } from '../components/Dashboard/Hero';
import { RecentProjects } from '../components/Dashboard/RecentProjects';
import { AvailableModules } from '../components/Dashboard/AvailableModules';
import { CurrentModule } from '../components/Dashboard/CurrentModule';
import { ProgressSummary, XpStreak } from '../components/Dashboard/ProgressSummary';
import { ErrorCard, Skeleton } from '../design/components';
import { useProgress, type ProgressView } from '../hooks/useProgress';
import { useUstaadT } from '../i18n/useUstaadT';
import { getLesson, LESSONS } from '../lessons';
import { isShellPath } from '../routes';
import { progressStore } from '../services/progressStore';
import './Dashboard.css';

const SKILLS_TOTAL = new Set(LESSONS.flatMap((l) => l.skills)).size;

function greetingKey(hour: number): 'morning' | 'afternoon' | 'evening' {
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afternoon';
  return 'evening';
}

function DashboardSkeleton() {
  return (
    <div className="u-dash__skeleton" role="status" aria-busy="true">
      <Skeleton height={240} className="u-dash__skel-hero" />
      <div className="u-stats">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} height={72} className="u-stat u-stat--skeleton" />
        ))}
      </div>
    </div>
  );
}

/**
 * Ustaad home. Everything shown comes from the progress document, the lesson data and the
 * learner's display name; a brand-new learner sees real zeros and a prompt to start Lesson 1.
 */
export function Dashboard() {
  const { t } = useUstaadT();
  useDocumentTitle(t('nav.dashboard'));
  return <DashboardView progress={useProgress()} />;
}

/** The dashboard for a given progress view. Split out so tests can render each state. */
export function DashboardView({ progress }: { progress: ProgressView }) {
  const { t } = useUstaadT();
  const navigate = useNavigate();
  const hour = useMemo(() => new Date().getHours(), []);

  const name = progress.doc.profile.displayName?.trim() || t('profile.learner');
  const greeting = t(`dashboard.greeting.${greetingKey(hour)}`, { name });

  if (progress.loading) return <div className="u-dash"><DashboardSkeleton /></div>;

  if (progress.error) {
    return (
      <div className="u-dash">
        <ErrorCard
          title={t('dashboard.errorTitle')}
          message={progress.error}
          onRetry={() => void progressStore.retry()}
        />
      </div>
    );
  }

  const rec = progress.recommended;
  const lesson = rec ? (getLesson(rec.lessonId) ?? null) : null;
  const step = rec && lesson ? Math.min(Math.max(rec.step, 0), lesson.steps.length - 1) : 0;
  const resuming = !!lesson && (step > 0 || progress.lessonState(lesson) === 'active');
  // A learner who has opened a topic and is resuming it is not new, even before the first step is completed.
  const isNew = progress.doc.events.length === 0 && !resuming;
  const currentModule = lesson?.level ?? progress.stats.currentLevel;

  // The learning path and certificate pages arrive in later tasks; link only to what exists.
  const doneLink = isShellPath('/certificate')
    ? { to: '/certificate', label: t('dashboard.allDone.certificate') }
    : isShellPath('/learn')
      ? { to: '/learn', label: t('dashboard.allDone.viewPath') }
      : null;

  return (
    <div className="u-dash">
      <Hero
        greeting={greeting}
        level={currentModule}
        lesson={lesson}
        step={step}
        resuming={resuming}
        isNew={isNew}
        doneLink={doneLink}
        onReviewFirst={() => navigate('/learn/l1')}
      />
      <QuickReview progress={progress} />
      <CurrentModule progress={progress} module={currentModule} currentTopicId={lesson?.id ?? null} />
      <AvailableModules progress={progress} excludeModule={currentModule} showPathLink={isShellPath('/learn')} />
      <ProgressSummary stats={progress.stats} skillsTotal={SKILLS_TOTAL} />
      <RecentProjects />
      <XpStreak stats={progress.stats} />
    </div>
  );
}
