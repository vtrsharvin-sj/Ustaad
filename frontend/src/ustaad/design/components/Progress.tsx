import React from 'react';
import { cx } from './util';

type Tone = 'primary' | 'success' | 'xp' | 'accent';

function clamp(value: number, max: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(value, 0), max);
}

export interface ProgressBarProps {
  value: number;
  max?: number;
  /** Accessible name. Required. */
  label: string;
  /** Show the label and "value / max" above the bar. */
  showLabel?: boolean;
  /** Text for assistive tech, e.g. "2 of 4 steps". */
  valueText?: string;
  tone?: Tone;
  size?: 'sm' | 'md';
  className?: string;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({ value, max = 100, label, showLabel, valueText, tone = 'primary', size = 'md', className }) => {
  const v = clamp(value, max);
  return (
    <div className={cx('uc uc-progress', `uc-progress--${tone}`, size === 'sm' && 'uc-progress--sm', className)}>
      {showLabel && (
        <div className="uc-progress__head" aria-hidden="true">
          <span>{label}</span>
          <span>{v} / {max}</span>
        </div>
      )}
      <div
        className="uc-progress__track"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={v}
        aria-valuetext={valueText}
      >
        <div className="uc-progress__bar" style={{ width: `${max > 0 ? (v / max) * 100 : 0}%` }} />
      </div>
    </div>
  );
};

export interface ProgressRingProps {
  value: number;
  max?: number;
  label: string;
  valueText?: string;
  size?: number;
  stroke?: number;
  tone?: Tone;
  /** Content in the middle; defaults to the percentage. */
  children?: React.ReactNode;
  className?: string;
}

export const ProgressRing: React.FC<ProgressRingProps> = ({ value, max = 100, label, valueText, size = 64, stroke = 6, tone = 'primary', children, className }) => {
  const v = clamp(value, max);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const frac = max > 0 ? v / max : 0;
  return (
    <div
      className={cx('uc uc-ring', `uc-ring--${tone}`, className)}
      style={{ width: size, height: size }}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={v}
      aria-valuetext={valueText}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle className="uc-ring__track" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} />
        <circle
          className="uc-ring__bar"
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
        />
      </svg>
      <span className="uc-ring__center" aria-hidden="true">{children ?? `${Math.round(frac * 100)}%`}</span>
    </div>
  );
};
