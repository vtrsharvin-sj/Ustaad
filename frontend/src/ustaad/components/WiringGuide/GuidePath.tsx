// The animated dashed path between the two pins of the next connection (task 9.8).
// It is drawn in world space inside Velxio's `.canvas-world`, so it follows pan and zoom by itself; the stroke
// keeps a constant screen width (`vector-effect: non-scaling-stroke`). The dash animation is switched off in CSS
// under prefers-reduced-motion, leaving a static dashed line.
import { bezierPath, type Pt } from './geometry';

export interface GuidePathProps {
  from: Pt;
  to: Pt;
}

export function GuidePath({ from, to }: GuidePathProps) {
  const d = bezierPath(from, to);
  return (
    <svg className="u-wg-path" width="1" height="1" aria-hidden="true" focusable="false">
      <path className="u-wg-path__under" d={d} />
      <path className="u-wg-path__line" d={d} data-testid="wg-path" />
    </svg>
  );
}
