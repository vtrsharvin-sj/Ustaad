import type { ReactNode } from 'react';
import { Award, BookOpenCheck, Flame, Route, Zap } from 'lucide-react';
import { ProgressBar } from '../../design/components';
import { useUstaadT } from '../../i18n/useUstaadT';
import type { Stats } from '../../core/progression';

export interface StatTilesProps {
  stats: Stats;
  /** Number of distinct skills in the course, from lesson data. */
  skillsTotal: number;
}

interface TileProps {
  tone: 'xp' | 'accent' | 'streak' | 'success' | 'primary';
  icon: ReactNode;
  label: string;
  value: string;
  /** Muted unit after the value, such as "/ 50". */
  suffix?: string;
  /** Full sentence for assistive tech. */
  spoken: string;
  children?: ReactNode;
}

function Tile({ tone, icon, label, value, suffix, spoken, children }: TileProps) {
  return (
    <li className={`u-stat u-stat--${tone}`} aria-label={spoken}>
      <span className="u-stat__icon" aria-hidden="true">{icon}</span>
      <span className="u-stat__value" aria-hidden="true">
        {value}
        {suffix && <span className="u-stat__suffix">{suffix}</span>}
      </span>
      <span className="u-stat__label" aria-hidden="true">{label}</span>
      {children}
    </li>
  );
}

/** Five tiles computed from the progress document. Nothing here is a placeholder value. */
export function StatTiles({ stats, skillsTotal }: StatTilesProps) {
  const { t } = useUstaadT();
  const percent = Math.round(stats.overallProgress * 100);
  const of = (value: number, total: number) => t('dashboard.stats.ofTotal', { value, total });
  const nf = new Intl.NumberFormat(undefined);
  return (
    <ul className="u-stats">
      <Tile
        tone="xp"
        icon={<Zap size={18} />}
        label={t('dashboard.stats.xp')}
        value={nf.format(stats.totalXp)}
        spoken={`${t('dashboard.stats.xp')}: ${nf.format(stats.totalXp)}`}
      />
      <Tile
        tone="accent"
        icon={<BookOpenCheck size={18} />}
        label={t('dashboard.stats.lessons')}
        value={String(stats.lessonsCompleted)}
        suffix={`/ ${stats.totalLessons}`}
        spoken={`${t('dashboard.stats.lessons')}: ${of(stats.lessonsCompleted, stats.totalLessons)}`}
      />
      <Tile
        tone="streak"
        icon={<Flame size={18} />}
        label={t('dashboard.stats.streak')}
        value={String(stats.streak)}
        spoken={`${t('dashboard.stats.streak')}: ${t('dashboard.stats.streakDays', { count: stats.streak })}`}
      />
      <Tile
        tone="success"
        icon={<Award size={18} />}
        label={t('dashboard.stats.skills')}
        value={String(stats.skillsMastered)}
        suffix={`/ ${skillsTotal}`}
        spoken={`${t('dashboard.stats.skills')}: ${of(stats.skillsMastered, skillsTotal)}`}
      />
      <Tile
        tone="primary"
        icon={<Route size={18} />}
        label={t('dashboard.stats.course')}
        value={`${percent}%`}
        spoken={`${t('dashboard.stats.course')}: ${percent}%`}
      >
        <ProgressBar
          value={percent}
          label={t('dashboard.stats.course')}
          valueText={`${percent}%`}
          size="sm"
          className="u-stat__bar"
        />
      </Tile>
    </ul>
  );
}
