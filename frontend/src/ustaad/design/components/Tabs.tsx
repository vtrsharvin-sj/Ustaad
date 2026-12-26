import React, { useId, useRef, useState } from 'react';
import { cx, rovingIndex } from './util';

export interface TabItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  disabled?: boolean;
  panel: React.ReactNode;
}

export interface TabsProps {
  items: TabItem[];
  /** Accessible name of the tab list. */
  label: string;
  value?: string;
  defaultValue?: string;
  onChange?: (id: string) => void;
  className?: string;
}

/** Automatic-activation tabs with roving tabindex (Left/Right/Home/End). */
export const Tabs: React.FC<TabsProps> = ({ items, label, value, defaultValue, onChange, className }) => {
  const base = useId();
  const [inner, setInner] = useState(defaultValue ?? items[0]?.id);
  const current = value ?? inner;
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  const enabled = items.filter((i) => !i.disabled);
  const select = (id: string, focus: boolean) => {
    if (value === undefined) setInner(id);
    onChange?.(id);
    if (focus) refs.current[id]?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const idx = enabled.findIndex((i) => i.id === current);
    const next = rovingIndex(e.key, Math.max(idx, 0), enabled.length);
    if (next === null) return;
    e.preventDefault();
    select(enabled[next].id, true);
  };

  const active = items.find((i) => i.id === current) ?? enabled[0];

  return (
    <div className={cx('uc uc-tabs', className)}>
      <div className="uc-tabs__list" role="tablist" aria-label={label} aria-orientation="horizontal" onKeyDown={onKeyDown}>
        {items.map((item) => {
          const selected = item.id === active?.id;
          return (
            <button
              key={item.id}
              ref={(el) => { refs.current[item.id] = el; }}
              type="button"
              role="tab"
              id={`${base}-tab-${item.id}`}
              aria-selected={selected}
              aria-controls={`${base}-panel-${item.id}`}
              tabIndex={selected ? 0 : -1}
              disabled={item.disabled}
              className="uc-tab"
              onClick={() => select(item.id, false)}
            >
              {item.icon && <span aria-hidden="true" style={{ display: 'inline-flex' }}>{item.icon}</span>}
              {item.label}
            </button>
          );
        })}
      </div>
      {active && (
        <div
          role="tabpanel"
          id={`${base}-panel-${active.id}`}
          aria-labelledby={`${base}-tab-${active.id}`}
          tabIndex={0}
          className="uc-tabs__panel"
        >
          {active.panel}
        </div>
      )}
    </div>
  );
};
