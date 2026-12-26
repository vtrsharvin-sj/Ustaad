// Shared frame and palette for the Ustaad spot illustrations.
// One 96x96 viewBox, one 1.75 stroke, rounded joins, token colours with hex
// fallbacks so the art themes in light and dark.
import type { ReactNode } from 'react';

export const C = {
  line: 'var(--u-text-muted, #a3b0c8)',
  fill: 'var(--u-surface-2, #18223a)',
  surface: 'var(--u-surface, #121a2e)',
  primary: 'var(--u-primary, #3b82f6)',
  accent: 'var(--u-accent, #22d3ee)',
  xp: 'var(--u-xp, #f59e0b)',
  danger: 'var(--u-danger, #f05252)',
  success: 'var(--u-success, #10b981)',
  text: 'var(--u-text, #e8edf7)',
} as const;

export const STROKE = 1.75;

export interface IllustrationProps {
  size?: number;
  title?: string;
}

interface FrameProps extends IllustrationProps {
  children: ReactNode;
}

export function Frame({ size = 96, title, children }: FrameProps) {
  const a11y = title ? { role: 'img' as const } : { 'aria-hidden': true as const, focusable: false };
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 96 96"
      width={size}
      height={size}
      fill="none"
      stroke={C.line}
      strokeWidth={STROKE}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...a11y}
    >
      {title ? <title>{title}</title> : null}
      {children}
    </svg>
  );
}
