import type { ReactNode } from 'react';
import type { AchievementId } from '../../core/gamification';
import './badges.css';

// One original 24x24 glyph per achievement, drawn with the same stroke system as the spot
// illustrations (currentColor, round caps). The medallion around it is CSS.
const GLYPHS: Record<AchievementId, ReactNode> = {
  // A spark leaping off a bolt.
  'first-spark': (
    <>
      <path d="M13.5 3 6.5 13H11l-1 8 7.5-10.5H13l.5-7.5Z" />
      <path d="M18.5 4.5v2M17.5 5.5h2" />
    </>
  ),
  // A copper trace between two pads, with a junction.
  'first-circuit': (
    <>
      <circle cx="5" cy="15" r="1.8" />
      <circle cx="19" cy="15" r="1.8" />
      <path d="M6.8 15H9l3-7 3 7h2.2" />
      <circle cx="12" cy="6" r="1.2" />
    </>
  ),
  // An LED with its rays.
  'led-master': (
    <>
      <path d="M8 14V10a4 4 0 0 1 8 0v4Z" />
      <path d="M6.5 14h11M10 14v6M14 14v4" />
      <path d="M12 2.5v1.2M4.8 5.8l.9.9M19.2 5.8l-.9.9" />
    </>
  ),
  // A magnifier with a check inside.
  'debug-detective': (
    <>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="m15 15 5.5 5.5" />
      <path d="m8 10.5 2 2 3.5-4" />
    </>
  ),
  // A sensor dot with signal arcs.
  'sensor-explorer': (
    <>
      <circle cx="7" cy="17" r="1.6" />
      <path d="M7 11.5a5.5 5.5 0 0 1 5.5 5.5M7 6.5A10.5 10.5 0 0 1 17.5 17" />
      <path d="M15 4.5h4.5V9" />
    </>
  ),
  // A microcontroller with legs.
  'arduino-architect': (
    <>
      <rect x="7" y="7" width="10" height="10" rx="1.5" />
      <rect x="10" y="10" width="4" height="4" rx=".6" />
      <path d="M10 4v3M14 4v3M10 17v3M14 17v3M4 10h3M4 14h3M17 10h3M17 14h3" />
    </>
  ),
};

export interface AchievementBadgeProps {
  id: AchievementId;
  earned: boolean;
  /** Diameter in px. */
  size?: number;
  className?: string;
}

/**
 * Round achievement badge. Earned badges are solid with a ring; unearned badges are a dashed
 * outline, so the two states differ in shape and not only in brightness. Decorative: the
 * surrounding card carries the name and state as text.
 */
export function AchievementBadge({ id, earned, size = 64, className }: AchievementBadgeProps) {
  const px = Math.round(size * 0.52);
  return (
    <span
      className={`u-badge-art${earned ? ' u-badge-art--earned' : ' u-badge-art--locked'}${className ? ` ${className}` : ''}`}
      style={{ width: size, height: size }}
      data-badge={id}
      aria-hidden="true"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        width={px}
        height={px}
        fill="none"
        stroke="currentColor"
        strokeWidth={earned ? 1.9 : 1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        focusable="false"
      >
        {GLYPHS[id]}
      </svg>
    </span>
  );
}
