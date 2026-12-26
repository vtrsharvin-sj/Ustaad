import React from 'react';
import { cx } from './util';

export interface EmptyStateProps {
  /** Illustration slot: an Ustaad illustration or a Lucide icon. */
  illustration?: React.ReactNode;
  title: string;
  body?: string;
  /** Usually a Button. */
  action?: React.ReactNode;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({ illustration, title, body, action, className }) => (
  <div className={cx('uc uc-empty', className)}>
    {illustration && <div className="uc-empty__art" aria-hidden="true">{illustration}</div>}
    <h3 className="uc-empty__title">{title}</h3>
    {body && <p className="uc-empty__body">{body}</p>}
    {action && <div className="uc-empty__action">{action}</div>}
  </div>
);
