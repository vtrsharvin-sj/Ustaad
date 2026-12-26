import React from 'react';
import { cx } from './util';

export type BadgeTone = 'neutral' | 'primary' | 'success' | 'xp' | 'danger';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  icon?: React.ReactNode;
}

export const Badge: React.FC<BadgeProps> = ({ tone = 'neutral', icon, className, children, ...rest }) => (
  <span className={cx('uc uc-badge', `uc-badge--${tone}`, className)} {...rest}>
    {icon && <span className="uc-badge__icon" aria-hidden="true">{icon}</span>}
    {children}
  </span>
);
