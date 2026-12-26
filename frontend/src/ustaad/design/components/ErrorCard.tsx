import React from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';
import { useUstaadT } from '../../i18n/useUstaadT';
import { Button } from './Button';
import { Card } from './Card';
import { cx } from './util';

export interface ErrorCardProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  className?: string;
}

/** Contained error with an optional Retry. Announced as an alert. */
export const ErrorCard: React.FC<ErrorCardProps> = ({ title, message, onRetry, className }) => {
  const { t } = useUstaadT();
  return (
    <Card role="alert" padding="sm" className={cx('uc-error', className)}>
      <span className="uc-error__icon" aria-hidden="true"><AlertTriangle size={20} /></span>
      <div className="uc-error__main">
        <div className="uc-error__title">{title ?? t('error.title')}</div>
        {message && <div className="uc-error__msg">{message}</div>}
        {onRetry && (
          <div className="uc-error__action">
            <Button variant="secondary" leadingIcon={<RotateCw size={14} />} onClick={onRetry}>
              {t('common.retry')}
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
};
