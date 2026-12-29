import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Search, X, Lock, ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { localizeLesson } from '../lessons/localize';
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
  const { t, lng } = useUstaadT();
  const [query, setQuery] = useState('');
  const [ids, setIds] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [fallback, setFallback] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  function change(value: string) {
    request.current?.abort();
    setBusy(false);
    setFallback(false);
    setIds(null);
    setQuery(value);
  }
  const words = query.trim().toLowerCase().split(/\s+/);
  const local = query.trim().length < 2 ? null : LESSONS.map(l => {
    const translated = localizeLesson(l, lng);
    const titles = [l.title, translated.title].join(' ').toLowerCase();
    const body = [l.tagline, translated.tagline, ...l.skills].join(' ').toLowerCase();
    const score = String(l.num) === query.trim() ? 100 : words.reduce((sum, w) =>
      sum + (titles.includes(w) ? 3 : body.includes(w) ? 1 : 0), 0);
    return { id: l.id, score };
  }).filter(x => x.score > 0).sort((a,b) => b.score - a.score).slice(0, 8).map(x => x.id);
  const hits = ids ?? local;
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
      })), { signal: controller.signal, timeoutMs: 8000 });
      if (!controller.signal.aborted) setIds(result);
    } catch {
      if (!controller.signal.aborted) {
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
        <Search size={18} aria-hidden="true" />
        <input id="topic-search" type="text" value={query} maxLength={200}
          placeholder={t('topicSearch.placeholder')} onChange={e => change(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') change(''); }} />
        {query && <button type="button" aria-label={t('projects.clearSearch')} onClick={() => { change(''); document.getElementById('topic-search')?.focus(); }}><X size={17} /></button>}
        <button type="submit" disabled={busy || query.trim().length < 2}>{busy ? t('topicSearch.busy') : t('topicSearch.go')}</button>
      </div>
    </form>
    <div aria-live="polite">
      {hits && <><p>{fallback || !ids ? t('topicSearch.local') : t('topicSearch.results')}</p>
        {hits.length === 0 && <p>{t('topicSearch.empty')}</p>}
        <ul>{hits.map(id => {
          const l = LESSONS.find(item => item.id === id);
          if (!l) return null;
          const locked = progress.lessonState(l) === 'locked';
          const Icon = locked ? Lock : progress.completed.has(id) ? CheckCircle2 : ArrowUpRight;
          const label = <><b>{String(l.num).padStart(2, '0')}</b><span>{localizeLesson(l, lng).title}
            <small>{t('levels.' + l.level)}{locked && ' · ' + t('path.state.locked')}</small></span><Icon size={17} aria-hidden="true" /></>;
          const step = progress.recommended?.lessonId === id ? progress.recommended.step : 0;
          return <li key={id}>{locked ? <div>{label}</div> :
            <Link to={'/learn/' + id + '?step=' + step}>{label}</Link>}</li>;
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
