import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Flame, Sparkles, Trophy } from 'lucide-react';
import { assessmentStatus } from '../components/Roadmap/ModuleCard';
import {
  ACHIEVEMENTS,
  SKILL_IDS,
  certificateEligibility,
  earnedAchievements,
  earnedAt,
  longestStreak,
  moduleCompletion,
  streak,
  weeklyGoalProgress,
  xpHistory,
  type XpEntry,
} from '../core/gamification';
import { AchievementBadge } from '../design/badges';
import { Badge, Button, Card, EmptyState, ErrorCard, ProgressBar, ProgressRing, SegmentedControl, Skeleton } from '../design/components';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useProgress, type ProgressView } from '../hooks/useProgress';
import { useUstaadT } from '../i18n/useUstaadT';
import { LESSONS, getLesson } from '../lessons';
import { localizeLesson } from '../lessons/localize';
import { MODULES } from '../lessons/modules';
import { isShellPath } from '../routes';
import { progressStore } from '../services/progressStore';
import './Achievements.css';

const PAGE_SIZE = 15;
const GOAL_OPTIONS = [1, 2, 3, 4, 5, 6, 7];

/** /achievements: badges, skill mastery, module progress, XP history and certificate status. */
export function Achievements() {
  const { t } = useUstaadT();
  useDocumentTitle(t('nav.achievements'));
  return <AchievementsView progress={useProgress()} />;
}

function formatDate(iso: string, lng: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat(lng, { dateStyle: 'medium' }).format(d);
}

/** The page for a given progress view. Split out so tests can render each state. */
export function AchievementsView({ progress, now }: { progress: ProgressView; now?: Date }) {
  const { t, lng } = useUstaadT();
  const [shown, setShown] = useState(PAGE_SIZE);
  const { doc } = progress;
  const clock = useMemo(() => now ?? new Date(), [now, doc]);

  const model = useMemo(() => {
    const earned = new Set(earnedAchievements(doc, LESSONS));
    return {
      earned,
      dates: earnedAt(doc, LESSONS),
      current: streak(doc, clock),
      longest: longestStreak(doc),
      goal: weeklyGoalProgress(doc, clock),
      modules: moduleCompletion(doc, LESSONS),
      history: xpHistory(doc).reverse(),
      cert: certificateEligibility(doc, LESSONS),
    };
  }, [doc, clock]);

  if (progress.loading) {
    return (
      <div className="u-ach" role="status" aria-busy="true">
        <Skeleton height={36} width="40%" />
        <Skeleton height={120} />
        <div className="u-ach__grid">
          {[0, 1, 2].map((i) => <Skeleton key={i} height={140} />)}
        </div>
      </div>
    );
  }
  if (progress.error) {
    return (
      <div className="u-ach">
        <ErrorCard title={t('dashboard.errorTitle')} message={progress.error} onRetry={() => void progressStore.retry()} />
      </div>
    );
  }

  const goalValue = String(model.goal.goal);
  const goalOptions = (GOAL_OPTIONS.includes(model.goal.goal) ? GOAL_OPTIONS : [...GOAL_OPTIONS, model.goal.goal]).map((n) => ({
    value: String(n),
    label: String(n),
  }));

  const skillRows = SKILL_IDS.map((id) => {
    const tagged = LESSONS.filter((l) => l.skills.includes(id));
    return { id, total: tagged.length, done: tagged.filter((l) => progress.completed.has(l.id)).length };
  }).filter((r) => r.total > 0);

  const visible = model.history.slice(0, shown);
  const certLink = isShellPath('/certificate');

  return (
    <div className="u-ach">
      <header className="u-ach__head">
        <h1 className="u-ach__title">{t('achPage.title')}</h1>
        <p className="u-ach__lead">{t('achPage.lead')}</p>
      </header>

      <section className="u-ach__summary" aria-label={t('achPage.summary')}>
        <Card className="u-ach__stat" padding="sm">
          <Sparkles size={18} aria-hidden="true" />
          <span className="u-ach__stat-label">{t('dashboard.stats.xp')}</span>
          <span className="u-ach__stat-value" data-testid="ach-xp">{progress.xp}</span>
        </Card>
        <Card className="u-ach__stat" padding="sm">
          <Flame size={18} aria-hidden="true" />
          <span className="u-ach__stat-label">{t('dashboard.stats.streak')}</span>
          <span className="u-ach__stat-value" data-testid="ach-streak">{t('dashboard.stats.streakDays', { count: model.current })}</span>
        </Card>
        <Card className="u-ach__stat" padding="sm">
          <Trophy size={18} aria-hidden="true" />
          <span className="u-ach__stat-label">{t('achPage.longest')}</span>
          <span className="u-ach__stat-value" data-testid="ach-longest">{t('dashboard.stats.streakDays', { count: model.longest })}</span>
        </Card>
        <Card className="u-ach__goal" padding="sm">
          <ProgressRing
            value={model.goal.count}
            max={Math.max(model.goal.goal, 1)}
            size={72}
            tone={model.goal.met ? 'success' : 'accent'}
            label={t('achPage.goal.label')}
            valueText={t('achPage.goal.progress', { count: model.goal.count, goal: model.goal.goal })}
          >
            {model.goal.count}/{model.goal.goal}
          </ProgressRing>
          <div className="u-ach__goal-main">
            <h2 className="u-ach__goal-title">{t('achPage.goal.label')}</h2>
            <p className="u-ach__muted" data-testid="ach-goal-text">
              {model.goal.met ? t('achPage.goal.met') : t('achPage.goal.progress', { count: model.goal.count, goal: model.goal.goal })}
            </p>
            <SegmentedControl
              label={t('achPage.goal.edit')}
              options={goalOptions}
              value={goalValue}
              onChange={(v) => void progress.setWeeklyGoal(Number(v))}
              className="u-ach__goal-edit"
            />
            <span className="u-ach__muted u-ach__goal-hint">{t('achPage.goal.hint')}</span>
          </div>
        </Card>
      </section>

      <section className="u-ach__sec" aria-labelledby="ach-badges">
        <div className="u-ach__sec-head">
          <h2 id="ach-badges" className="u-ach__sec-title">{t('achPage.badges')}</h2>
          <span className="u-ach__muted">{t('achPage.earnedCount', { earned: model.earned.size, total: ACHIEVEMENTS.length })}</span>
        </div>
        <ul className="u-ach__grid" role="list">
          {ACHIEVEMENTS.map((a) => {
            const isEarned = model.earned.has(a.id);
            const when = model.dates[a.id];
            return (
              <li key={a.id} className={`u-ach__badge${isEarned ? ' u-ach__badge--earned' : ''}`} data-achievement={a.id} data-earned={isEarned}>
                <AchievementBadge id={a.id} earned={isEarned} size={64} />
                <div className="u-ach__badge-main">
                  <h3 className="u-ach__badge-name">{t(a.nameKey)}</h3>
                  <p className="u-ach__muted">{t(a.conditionKey)}</p>
                  <p className="u-ach__badge-state">
                    {isEarned ? (
                      <Badge tone="success" icon={<Award size={13} />}>{t('achPage.earned')}</Badge>
                    ) : (
                      <Badge tone="neutral">{t('achPage.notEarned')}</Badge>
                    )}
                    {isEarned && (
                      <span className="u-ach__date" data-testid="ach-date">
                        {when && !when.imported && when.at
                          ? t('achPage.earnedOn', { date: formatDate(when.at, lng) })
                          : t('achPage.imported')}
                      </span>
                    )}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="u-ach__sec" aria-labelledby="ach-skills">
        <h2 id="ach-skills" className="u-ach__sec-title">{t('achPage.skills')}</h2>
        <ul className="u-ach__rows" role="list">
          {skillRows.map((r) => (
            <li key={r.id} className="u-ach__row" data-skill={r.id}>
              <div className="u-ach__row-head">
                <span className="u-ach__row-name">{t(`skills.${r.id}`)}</span>
                <span className="u-ach__muted u-ach__num">{t('achPage.skillCount', { done: r.done, total: r.total })}</span>
              </div>
              <ProgressBar
                tone={r.done === r.total ? 'success' : 'accent'}
                size="sm"
                value={r.done}
                max={r.total}
                label={t(`skills.${r.id}`)}
                valueText={t('achPage.skillCount', { done: r.done, total: r.total })}
              />
            </li>
          ))}
        </ul>
      </section>

      <section className="u-ach__sec" aria-labelledby="ach-modules">
        <h2 id="ach-modules" className="u-ach__sec-title">{t('achPage.modules')}</h2>
        <ul className="u-ach__rows" role="list">
          {model.modules.map((m) => {
            const info = MODULES.find((x) => x.number === m.level);
            const status = info ? assessmentStatus(info, progress, LESSONS) : 'notStarted';
            const pct = Math.round(m.fraction * 100);
            return (
              <li key={m.level} className="u-ach__row" data-module={m.level} data-assessment={status}>
                <div className="u-ach__row-head">
                  <span className="u-ach__row-name">{t('path.mod.label', { n: m.level })}: {t(`levels.${m.level}`)}</span>
                  <span className="u-ach__muted u-ach__num">
                    {t('achPage.moduleCount', { done: m.done, total: m.total })} Â· {t('path.mod.complete', { pct })}
                  </span>
                </div>
                <ProgressBar
                  tone={m.done === m.total ? 'success' : 'primary'}
                  size="sm"
                  value={m.done}
                  max={Math.max(m.total, 1)}
                  label={t('path.mod.label', { n: m.level })}
                  valueText={t('path.mod.complete', { pct })}
                />
                <span className="u-ach__muted">{t('path.mod.assessmentStatus', { status: t(`path.mod.assess.${status}`) })}</span>
                {m.total > 0 && m.done === m.total && certLink && (
                  <Link className="u-ach__cta" to={`/certificate?module=${m.level}`}>{t('achPage.certOpen')}</Link>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="u-ach__sec" aria-labelledby="ach-history">
        <h2 id="ach-history" className="u-ach__sec-title">{t('achPage.history')}</h2>
        {model.history.length === 0 ? (
          <EmptyState
            illustration={<Sparkles size={32} />}
            title={t('achPage.emptyTitle')}
            body={t('dashboard.emptyPrompt')}
            action={<Link className="u-ach__cta" to="/learn/l1">{t('dashboard.startLesson1')}</Link>}
          />
        ) : (
          <>
            <ul className="u-ach__hist" role="list" data-testid="ach-history">
              {visible.map((e, i) => (
                <HistoryRow key={`${e.kind}:${e.key}:${i}`} entry={e} lng={lng} />
              ))}
            </ul>
            {shown < model.history.length && (
              <Button variant="secondary" onClick={() => setShown((n) => n + PAGE_SIZE)}>
                {t('achPage.showMore', { left: model.history.length - shown })}
              </Button>
            )}
          </>
        )}
      </section>

      <section className="u-ach__sec" aria-labelledby="ach-cert">
        <h2 id="ach-cert" className="u-ach__sec-title">{t('achPage.certificate')}</h2>
        <Card padding="sm" className="u-ach__cert" data-testid="ach-cert" data-eligible={model.cert.eligible}>
          {model.cert.eligible ? (
            <>
              <p>{t('achPage.certReady')}</p>
              {certLink && <Link className="u-ach__cta" to="/certificate">{t('achPage.certOpen')}</Link>}
            </>
          ) : (
            <>
              <p>{t('achPage.certRemaining', { count: model.cert.remaining.length })}</p>
              <ProgressBar
                tone="accent"
                size="sm"
                value={model.cert.completed}
                max={Math.max(model.cert.total, 1)}
                label={t('achPage.certificate')}
                valueText={t('path.overall', { done: model.cert.completed, total: model.cert.total })}
              />
            </>
          )}
        </Card>
      </section>
    </div>
  );
}

function HistoryRow({ entry, lng }: { entry: XpEntry; lng: string }) {
  const { t } = useUstaadT();
  const hash = entry.key.lastIndexOf('#');
  const id = hash < 0 ? entry.key : entry.key.slice(0, hash);
  const step = hash < 0 ? null : Number(entry.key.slice(hash + 1)) + 1;
  const lesson = getLesson(id);
  const title = lesson ? localizeLesson(lesson, lng).title : id;
  const where = lesson
    ? step !== null && Number.isFinite(step)
      ? t('achPage.whereStep', { num: lesson.num, title, step })
      : t('achPage.where', { num: lesson.num, title })
    : id;
  return (
    <li className="u-ach__hist-row" data-imported={entry.imported}>
      <div className="u-ach__hist-main">
        <span className="u-ach__hist-label">{t(entry.labelKey)}</span>
        <span className="u-ach__muted">{where}</span>
      </div>
      <div className="u-ach__hist-side">
        <span className="u-ach__xp">{t('progress.xpEarned', { count: entry.amount })}</span>
        <span className="u-ach__muted">
          {entry.at ? formatDate(entry.at, lng) : t('achPage.imported')}
        </span>
      </div>
    </li>
  );
}
