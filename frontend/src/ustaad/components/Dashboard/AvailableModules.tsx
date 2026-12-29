import { Link } from 'react-router-dom';
import { ArrowRight, Check, Lock } from 'lucide-react';
import type { LessonV2 } from '../../core/types';
import { ProgressBar } from '../../design/components';
import { Illustration } from '../../design/illustrations';
import type { ProgressView } from '../../hooks/useProgress';
import { useUstaadT } from '../../i18n/useUstaadT';
import { LESSONS } from '../../lessons';
import { MODULES } from '../../lessons/modules';
import { unlockText } from '../LessonCard/unlockText';
import { preloadEditor } from './editorLinks';

export interface AvailableModulesProps {
  progress: ProgressView;
  /** The module already shown in full above; it is left out of this row. */
  excludeModule: number;
  /** Show "View all" to /learn. Passed only when that route exists. */
  showPathLink?: boolean;
  lessons?: readonly LessonV2[];
}

/** One compact tile per other module: number, title, art, percent complete, or the exact unlock condition. */
export function AvailableModules({ progress, excludeModule, showPathLink = false, lessons = LESSONS }: AvailableModulesProps) {
  const { t } = useUstaadT();
  const others = MODULES.filter((m) => m.number !== excludeModule);
  if (others.length === 0) return null;
  return (
    <section className="u-am" aria-labelledby="u-am-title">
      <div className="u-sec__head">
        <h2 id="u-am-title" className="u-sec__title">{t('dashboard.modules.title')}</h2>
        {showPathLink && (
          <Link to="/learn" className="u-sec__link">
            {t('dashboard.viewAll')}
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        )}
      </div>
      <ul className="u-am__list">
        {others.map((m) => {
          const topics = lessons.filter((l) => l.level === m.number).sort((a, b) => a.num - b.num);
          const done = topics.filter((l) => progress.completed.has(l.id)).length;
          const percent = topics.length ? Math.round((done / topics.length) * 100) : 0;
          const unlocked = progress.isLevelUnlocked(m.number);
          const title = t(`levels.${m.number}`);
          const label = t('dashboard.modules.label', { n: m.number });
          const complete = topics.length > 0 && done === topics.length;
          const target = topics.find((l) => !progress.completed.has(l.id)) ?? topics[0];
          const condition = unlocked ? null : (unlockText(t, progress.unlockRequirements(m.number)) ?? t('lesson.status.locked'));
          const body = (
            <>
              <span className="u-am__art" aria-hidden="true"><Illustration id={m.illustration} size={44} /></span>
              <span className="u-am__text">
                <span className="u-am__label">{label}</span>
                <span className="u-am__name">{title}</span>
                {unlocked ? (
                  <>
                    <span className="u-am__pct">
                      {complete && <Check size={13} strokeWidth={3} aria-hidden="true" />}
                      {t('dashboard.modules.percent', { percent })}
                    </span>
                    <ProgressBar size="sm" value={percent} label={`${label}: ${title}`} valueText={`${percent}%`} className="u-am__bar" />
                  </>
                ) : (
                  <span className="u-am__lock"><Lock size={13} aria-hidden="true" /><span>{condition}</span></span>
                )}
              </span>
            </>
          );
          return (
            <li key={m.number}>
              {unlocked && target ? (
                <Link
                  to={`/learn/${target.id}`}
                  className="u-am__tile"
                  data-module={m.number}
                  aria-label={t('dashboard.modules.open', { n: m.number, title })}
                  onPointerEnter={preloadEditor}
                  onFocus={preloadEditor}
                >
                  {body}
                </Link>
              ) : (
                <div className="u-am__tile u-am__tile--locked" data-module={m.number} role="group" aria-disabled="true" aria-label={`${label}: ${title}. ${condition ?? ''}`}>
                  {body}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
