import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Lock } from 'lucide-react';
import { LEVELS } from '../../core/progression';
import type { LessonV2 } from '../../core/types';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import type { ProgressView } from '../../hooks/useProgress';
import { useUstaadT } from '../../i18n/useUstaadT';
import { LESSONS } from '../../lessons';
import { MODULES } from '../../lessons/modules';
import { LevelSection, type LevelStatus } from './LevelSection';
import { ModuleCard } from './ModuleCard';
import './roadmap.css';

export interface RoadmapProps {
  progress: ProgressView;
  /** `compact`: current level plus a next-level summary (Dashboard). `full`: all levels (Learning Path). */
  variant: 'compact' | 'full';
  lessons?: readonly LessonV2[];
}

/** True when the element is already comfortably on screen, so no scroll is needed. */
function isInView(el: Element): boolean {
  const r = el.getBoundingClientRect();
  const h = window.innerHeight || document.documentElement.clientHeight;
  return r.top >= 0 && r.bottom <= h && r.left >= 0 && r.right <= (window.innerWidth || 0);
}

/**
 * The learning path: levels linked by a circuit trace that fills as lessons are completed.
 * Everything shown comes from the progress view and the lesson data.
 */
export function Roadmap({ progress, variant, lessons = LESSONS }: RoadmapProps) {
  const { t } = useUstaadT();
  const reduced = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const [overrides, setOverrides] = useState<Record<number, boolean>>({});

  const byLevel = useMemo(() => {
    const map = new Map<number, LessonV2[]>();
    for (const l of lessons) map.set(l.level, [...(map.get(l.level) ?? []), l]);
    for (const list of map.values()) list.sort((a, b) => a.num - b.num);
    return map;
  }, [lessons]);

  const recommendedId = progress.recommended?.lessonId ?? null;
  const recommendedStep = progress.recommended?.step ?? 0;
  const recLevel = recommendedId ? lessons.find((l) => l.id === recommendedId)?.level : undefined;
  const currentLevel = recLevel ?? progress.stats.currentLevel;

  const statusOf = (level: number): LevelStatus => {
    const list = byLevel.get(level) ?? [];
    const done = list.filter((l) => progress.completed.has(l.id)).length;
    if (list.length > 0 && done === list.length) return 'completed';
    if (level === currentLevel) return 'current';
    return progress.isLevelUnlocked(level) ? 'unlocked' : 'locked';
  };

  const defaultOpen = (level: number): boolean => {
    const s = statusOf(level);
    return s === 'current';
  };
  const isOpen = (level: number) => overrides[level] ?? defaultOpen(level);
  const toggle = (level: number) => setOverrides((o) => ({ ...o, [level]: !isOpen(level) }));

  // Full page: bring the recommended lesson into view once, if it is not already visible.
  const scrolled = useRef(false);
  useEffect(() => {
    if (variant !== 'full' || scrolled.current || progress.loading) return;
    scrolled.current = true;
    const el = rootRef.current?.querySelector<HTMLElement>('[data-recommended="true"]');
    if (!el || isInView(el)) return;
    el.scrollIntoView?.({ block: 'center', inline: 'center', behavior: reduced ? 'auto' : 'smooth' });
  }, [variant, progress.loading, reduced]);

  const jumpTo = useCallback(
    (level: number) => {
      setOverrides((o) => ({ ...o, [level]: true }));
      requestAnimationFrame(() => {
        const section = rootRef.current?.querySelector<HTMLElement>(`#level-${level}`);
        section?.scrollIntoView?.({ block: 'start', behavior: reduced ? 'auto' : 'smooth' });
        section?.querySelector<HTMLElement>('.u-mc__title')?.focus({ preventScroll: true });
      });
    },
    [reduced],
  );

  if (variant === 'compact') {
    const next = currentLevel < LEVELS.length ? currentLevel + 1 : null;
    return (
      <div className="u-rm u-rm--compact" role="region" aria-labelledby="u-rm-compact-title" ref={rootRef}>
        <div className="u-rm__bar">
          <h2 id="u-rm-compact-title" className="u-rm__bar-title">{t('dashboard.roadmap')}</h2>
          <Link to="/learn" className="u-rm__viewall">
            {t('path.viewFull')}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <div className="u-rm__levels">
          <LevelSection
            level={currentLevel}
            lessons={byLevel.get(currentLevel) ?? []}
            progress={progress}
            status={statusOf(currentLevel)}
            isLast={next === null}
            recommendedId={recommendedId}
            recommendedStep={recommendedStep}
            expanded
            layout="scroll"
            headingLevel={3}
          />
          {next !== null && (
            <LevelSection
              level={next}
              lessons={byLevel.get(next) ?? []}
              progress={progress}
              status={statusOf(next)}
              isLast
              recommendedId={recommendedId}
              recommendedStep={recommendedStep}
              expanded={false}
              layout="scroll"
              summary
              headingLevel={3}
              eyebrow={t('path.nextLevel')}
            />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="u-rm u-rm--full" ref={rootRef}>
      <nav className="u-rm__jump" aria-label={t('path.levelNav')}>
        <ol>
          {LEVELS.map((level) => {
            const s = statusOf(level);
            return (
              <li key={level}>
                <button type="button" className={`u-rm__jump-btn u-rm__jump-btn--${s}`} onClick={() => jumpTo(level)}>
                  <span className="u-rm__jump-num" aria-hidden="true">{level}</span>
                  <span className="u-rm__jump-label">{t(`levels.${level}`)}</span>
                  {s === 'locked' && <Lock size={14} aria-label={t('path.state.locked')} role="img" />}
                  {s === 'completed' && <Check size={14} strokeWidth={3} aria-label={t('path.state.completed')} role="img" />}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
      <div className="u-rm__levels">
        {MODULES.map((module) => (
          <ModuleCard
            key={module.number}
            module={module}
            lessons={byLevel.get(module.number) ?? []}
            progress={progress}
            status={statusOf(module.number)}
            recommendedId={recommendedId}
            recommendedStep={recommendedStep}
            expanded={isOpen(module.number)}
            onToggle={() => toggle(module.number)}
            headingLevel={2}
          />
        ))}
      </div>
    </div>
  );
}
