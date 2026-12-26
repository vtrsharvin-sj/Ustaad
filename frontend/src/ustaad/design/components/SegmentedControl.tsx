import React, { useRef } from 'react';
import { cx, rovingIndex } from './util';

export interface SegmentOption<T extends string = string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
  disabled?: boolean;
}

export interface SegmentedControlProps<T extends string = string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Accessible name of the group. */
  label: string;
  block?: boolean;
  className?: string;
}

/** Single-choice radiogroup. Arrow keys move and select; only the checked option is in the tab order. */
export function SegmentedControl<T extends string = string>({ options, value, onChange, label, block, className }: SegmentedControlProps<T>) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const enabledIdx = options.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const cur = enabledIdx.indexOf(options.findIndex((o) => o.value === value));
    const next = rovingIndex(e.key, Math.max(cur, 0), enabledIdx.length, true);
    if (next === null) return;
    e.preventDefault();
    const target = enabledIdx[next];
    onChange(options[target].value);
    refs.current[target]?.focus();
  };

  return (
    <div role="radiogroup" aria-label={label} className={cx('uc uc-seg', block && 'uc-seg--block', className)} onKeyDown={onKeyDown}>
      {options.map((o, i) => {
        const checked = o.value === value;
        return (
          <button
            key={o.value}
            ref={(el) => { refs.current[i] = el; }}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            disabled={o.disabled}
            className="uc-seg__opt"
            onClick={() => onChange(o.value)}
          >
            {o.icon && <span aria-hidden="true" style={{ display: 'inline-flex' }}>{o.icon}</span>}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
