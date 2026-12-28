import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { LESSONS } from '../lessons';
import { searchTopics } from '../services/api';
import { ErrorCard, ProgressBar, Skeleton } from '../design/components';
import { Roadmap } from '../components/Roadmap/Roadmap';
import { LessonCardSkeleton } from '../components/LessonCard/LessonCard';
import { useProgress, type ProgressView } from '../hooks/useProgress';
import { useUstaadT } from '../i18n/useUstaadT';
import { progressStore } from '../services/progressStore';
import './LearningPath.css';

function TopicSearch({ progress }: { progress: ProgressView }) {
  const { t } = useUstaadT();
  const [query, setQuery] = useState('');
  const [ids, setIds] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [fallback, setFallback] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  async function submit(e: FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (q.length < 2) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setFallback(false);
    try {
      const result = await searchTopics(q, LESSONS.map(l => ({
        id: l.id, text: (l.title + '. ' + l.tagline + '. ' + l.skills.join(', ')).slice(0, 700),
      })), { signal: controller.signal });
      if (!controller.signal.aborted) setIds(result);
    } catch {
      if (!controller.signal.aborted) {
        const words = q.toLowerCase().split(/\s+/);
        setIds(LESSONS.map(l => ({ l, score: words.filter(w =>
          (l.title + ' ' + l.tagline + ' ' + l.skills.join(' ')).toLowerCase().includes(w)).length }))
          .filter(x => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 8).map(x => x.l.id));
        setFallback(true);
      }
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  return <section className="u-topic-search">
    <form onSubmit={submit} role="search">
      <label htmlFor="topic-search">{t('topicSearch.label')}</label>
      <div className="u-topic-search__row">
        <input id="topic-search" type="search" value={query} maxLength={200}
          placeholder={t('topicSearch.placeholder')} onChange={e => setQuery(e.target.value)} />
        <button type="submit" disabled={busy || query.trim().length < 2}>{busy ? t('topicSearch.busy') : t('topicSearch.go')}</button>
      </div>
    </form>
    <div aria-live="polite">
      {ids && <><p>{fallback ? t('topicSearch.local') : t('topicSearch.results')}</p>
        {ids.length === 0 && <p>{t('topicSearch.empty')}</p>}
        <ul>{ids.map(id => {
          const l = LESSONS.find(item => item.id === id);
          if (!l) return null;
          return <li key={id}>{progress.isLevelUnlocked(l.level)
            ? <Link to={'/learn/' + l.id}>{l.title}</Link>
            : <span>{l.title} · {t('path.state.locked')}</span>}</li>;
        })}</ul></>}
    </div>
  </section>;
}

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
      <TopicSearch progress={progress} />
      <Roadmap progress={progress} variant="full" />
    </div>
  );
}
