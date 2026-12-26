import { Monogram } from './Monogram';

export interface LogoProps {
  /** `full` is mark + wordmark, `mark` is the monogram only. */
  variant?: 'full' | 'mark';
  /** Height of the monogram in px; the wordmark scales with it. */
  size?: number;
  className?: string;
}

export function Logo({ variant = 'full', size = 32, className }: LogoProps) {
  if (variant === 'mark') {
    return <Monogram size={size} title="Ustaad" className={className} />;
  }
  return (
    <span
      className={className}
      style={{ display: 'inline-flex', alignItems: 'center', gap: Math.round(size * 0.28) }}
    >
      <Monogram size={size} />
      <span
        style={{
          fontFamily: "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif",
          fontWeight: 700,
          fontSize: Math.round(size * 0.72),
          lineHeight: 1,
          letterSpacing: '-0.02em',
          color: 'var(--u-text, currentColor)',
        }}
      >
        Ustaad
      </span>
    </span>
  );
}

export default Logo;
