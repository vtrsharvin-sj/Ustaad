import React from 'react';
import { cx } from './util';

export const Kbd: React.FC<React.HTMLAttributes<HTMLElement>> = ({ className, ...rest }) => (
  <kbd className={cx('uc uc-kbd', className)} {...rest} />
);
