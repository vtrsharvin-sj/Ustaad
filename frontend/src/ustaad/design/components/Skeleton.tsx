import React from 'react';
import { cx } from './util';

export interface SkeletonProps {
  variant?: 'text' | 'rect' | 'circle';
  width?: number | string;
  height?: number | string;
  className?: string;
  style?: React.CSSProperties;
}

/** Placeholder block. Shimmers via .u-shimmer, which is static under reduced motion. Decorative (aria-hidden). */
export const Skeleton: React.FC<SkeletonProps> = ({ variant = 'rect', width, height, className, style }) => (
  <span
    aria-hidden="true"
    className={cx('uc uc-skel u-shimmer', variant === 'text' && 'uc-skel--text', variant === 'circle' && 'uc-skel--circle', className)}
    style={{ width: width ?? (variant === 'text' ? '100%' : undefined), height, ...style }}
  />
);
