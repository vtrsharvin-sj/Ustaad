import { useId } from 'react';

export interface MonogramProps {
  /** Rendered width and height in px. */
  size?: number;
  /** Accessible name. When omitted the mark is decorative (aria-hidden). */
  title?: string;
  className?: string;
}

/**
 * The Ustaad mark: the Devanagari letter "उ" drawn as a headline, a stem and
 * a bowl, whose final stroke turns into a circuit trace that ends in a lit LED.
 * Geometry is shared with public/favicon.svg (64 x 64 grid, 5 unit stroke).
 */
export const MONOGRAM_STEM_PATH = 'M25 15 V32 Q25 47 40 47 H43 L51 39 V33';
export const MONOGRAM_HEADLINE_PATH = 'M12 15 H48';
export const MONOGRAM_BAR_PATH = 'M25 29 H34';

export function Monogram({ size = 32, title, className }: MonogramProps) {
  const titleId = useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-labelledby={title ? titleId : undefined}
      focusable="false"
    >
      {title ? <title id={titleId}>{title}</title> : null}
      <g transform="translate(32 33) scale(1.12) translate(-32 -32)">
        <g
          stroke="var(--u-primary, #3B82F6)"
          strokeWidth={5}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d={MONOGRAM_HEADLINE_PATH} />
          <path d={MONOGRAM_STEM_PATH} />
          <path d={MONOGRAM_BAR_PATH} />
        </g>
        <circle cx="51" cy="26" r="6" fill="var(--u-accent, #22D3EE)" />
      </g>
    </svg>
  );
}

export default Monogram;
