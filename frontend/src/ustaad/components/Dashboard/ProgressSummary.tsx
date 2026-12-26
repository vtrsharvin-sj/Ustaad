import type { ReactNode } from 'react';
import { Award, BookOpenCheck, Flame, Route, Zap } from 'lucide-react';
import { ProgressBar } from '../../design/components';
import { useUstaadT } from '../../i18n/useUstaadT';
import type { Stats } from '../../core/progression';

export interface SummaryProps {
  stats: Stats;
  /** Number of distinct skills in the course, from lesson data. */
  skillsTotal: number;
}

interface ItemProps {
  tone: 'xp' | 'accent' | 'success' | 'primary';
  icon: ReactNode;
  label: string;
  value: string;
  /** Muted unit after the value, such as "/ 50". */
  suffix?: string;
  /** Full sentence for assistive tech. */
  spoken: string;
  children?: ReactNode;
}

function Item({ tone, icon, label, value, suffix, spoken, children }: ItemProps) {
  return (
    <li className={`u-stat u-stat--${tone}`} aria-label={spoken}>
      <span className="u-stat__icon" aria-hidden="true">{icon}</span>
      <span className="u-stat__body" aria-hidden="true">
        <span className="u-stat__label">{label}</span>
        <span className="u-stat__value">
          {value}
          {suffix && <span className="u-stat__suffix">{suffix}</span>}
        </span>
      </span>
      {children}
    </li>
  );
}

/** Course progress, topics completed and skills mastered, in one compact strip. */
export function ProgressSummary({ stats, skillsTotal }: SummaryProps) {
  const { t } = useUstaadT();
  const percent = Math.round(stats.overallProgress * 100);
  const of = (value: number, total: number) => t('dashboard.stats.ofTotal', { value, total });
  return (
    <section className="u-sum" aria-labelledby="u-sum-title">
      <h2 id="u-sum-title" className="u-sec__title">{t('dashboard.progressTitle')}</h2>
      <ul className="u-stats u-stats--summary">
        <Item
          tone="primary"
          icon={<Route size={16} />}
          label={t('dashboard.stats.course')}
          value={`${percent}%`}
          spoken={`${t('dashboard.stats.course')}: ${percent}%`}
        >
          <ProgressBar value={percent} label={t('dashboard.stats.course')} valueText={`${percent}%`} size="sm" className="u-stat__bar" />
        </Item>
        <Item
          tone="accent"
          icon={<BookOpenCheck size={16} />}
          label={t('dashboard.stats.lessons')}
          value={String(stats.lessonsCompleted)}
          suffix={`/ ${stats.totalLessons}`}
          spoken={`${t('dashboard.stats.lessons')}: ${of(stats.lessonsCompleted, stats.totalLessons)}`}
        />
        <Item
          tone="success"
          icon={<Award size={16} />}
          label={t('dashboard.stats.skills')}
          value={String(stats.skillsMastered)}
          suffix={`/ ${skillsTotal}`}
          spoken={`${t('dashboard.stats.skills')}: ${of(stats.skillsMastered, skillsTotal)}`}
        />
      </ul>
    </section>
  );
}

/** XP and day streak: real totals only. Badges are not shown until the achievements page exists. */
export function XpStreak({ stats }: { stats: Stats }) {
  const { t } = useUstaadT();
  const nf = new Intl.NumberFormat(undefined);
  return (
    <section className="u-xps" aria-labelledby="u-xps-title">
      <h2 id="u-xps-title" className="u-sec__title">{t('dashboard.xpTitle')}</h2>
      <ul className="u-stats u-stats--xp">
        <Item
          tone="xp"
          icon={<Zap size={16} />}
          label={t('dashboard.stats.xp')}
          value={nf.format(stats.totalXp)}
          spoken={`${t('dashboard.stats.xp')}: ${nf.format(stats.totalXp)}`}
        />
        <Item
          tone="xp"
          icon={<Flame size={16} />}
          label={t('dashboard.stats.streak')}
          value={String(stats.streak)}
          spoken={`${t('dashboard.stats.streak')}: ${t('dashboard.stats.streakDays', { count: stats.streak })}`}
        />
      </ul>
    </section>
  );
}
