// Tab bar for workspaces below 768px: Canvas, Code, Tutor, Console. Sits at the bottom (thumb zone).
// WAI-ARIA tabs pattern: one tab in the tab order, arrows/Home/End move and select.
import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { CircuitBoard, Code2, GraduationCap, SquareTerminal } from 'lucide-react';
import { MOBILE_TABS } from '../../core/layout';
import type { MobileTab } from '../../core/layout';
import { useUstaadT } from '../../i18n/useUstaadT';
import { subscribeTutorMessages } from '../../services/tutorEvents';
import './MobileTabs.css';

export const MOBILE_MAIN_PANEL_ID = 'uws-main-panel';
export const MOBILE_TUTOR_PANEL_ID = 'uws-tutor';
export const mobileTabId = (tab: MobileTab) => `uws-tab-${tab}`;

const ICONS: Record<MobileTab, ReactNode> = {
  canvas: <CircuitBoard size={20} aria-hidden="true" />,
  code: <Code2 size={20} aria-hidden="true" />,
  tutor: <GraduationCap size={20} aria-hidden="true" />,
  console: <SquareTerminal size={20} aria-hidden="true" />,
};

/** True from the moment the tutor posts a message while another tab is active, until the Tutor tab opens. */
export function useTutorBadge(active: MobileTab): boolean {
  const [badge, setBadge] = useState(false);
  useEffect(
    () =>
      subscribeTutorMessages(() => {
        if (active !== 'tutor') setBadge(true);
      }),
    [active],
  );
  useEffect(() => {
    if (active === 'tutor') setBadge(false);
  }, [active]);
  return badge;
}

export interface MobileTabsProps {
  value: MobileTab;
  onChange: (tab: MobileTab) => void;
  /** Show the new-message dot on the Tutor tab. */
  tutorBadge?: boolean;
}

export function MobileTabs({ value, onChange, tutorBadge = false }: MobileTabsProps) {
  const { t } = useUstaadT();
  const refs = useRef<Partial<Record<MobileTab, HTMLButtonElement | null>>>({});

  const move = (to: MobileTab) => {
    onChange(to);
    refs.current[to]?.focus();
  };
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, tab: MobileTab) => {
    const i = MOBILE_TABS.indexOf(tab);
    let next: MobileTab | null = null;
    if (e.key === 'ArrowRight') next = MOBILE_TABS[(i + 1) % MOBILE_TABS.length];
    else if (e.key === 'ArrowLeft') next = MOBILE_TABS[(i - 1 + MOBILE_TABS.length) % MOBILE_TABS.length];
    else if (e.key === 'Home') next = MOBILE_TABS[0];
    else if (e.key === 'End') next = MOBILE_TABS[MOBILE_TABS.length - 1];
    if (next) {
      e.preventDefault();
      move(next);
    }
  };

  return (
    <div className="uws-tabs" role="tablist" aria-label={t('workspace.tabs.label')} data-testid="mobile-tabs">
      {MOBILE_TABS.map((tab) => {
        const selected = tab === value;
        const showBadge = tab === 'tutor' && tutorBadge && !selected;
        return (
          <button
            key={tab}
            ref={(el) => {
              refs.current[tab] = el;
            }}
            type="button"
            role="tab"
            id={mobileTabId(tab)}
            className="uws-tab"
            data-tab={tab}
            aria-label={showBadge ? `${t(`workspace.tabs.${tab}`)}, ${t('workspace.tabs.newMessage')}` : undefined}
            aria-selected={selected}
            aria-controls={tab === 'tutor' ? MOBILE_TUTOR_PANEL_ID : MOBILE_MAIN_PANEL_ID}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab)}
            onKeyDown={(e) => onKeyDown(e, tab)}
          >
            <span className="uws-tab-icon">
              {ICONS[tab]}
              {showBadge && (
                <span className="uws-tab-badge" data-testid="tutor-badge" aria-hidden="true" />
              )}
            </span>
            <span className="uws-tab-text">{t(`workspace.tabs.${tab}`)}</span>
          </button>
        );
      })}
    </div>
  );
}
