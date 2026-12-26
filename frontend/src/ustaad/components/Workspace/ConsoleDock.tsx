import type { ReactNode } from 'react';
import { useCompileLogsStore } from '../../../store/useCompileLogsStore';
import { useSimulatorStore } from '../../../store/useSimulatorStore';
import { useUstaadT } from '../../i18n/useUstaadT';
import { useUstaadLayoutStore } from '../../stores/useUstaadLayoutStore';
import './ConsoleDock.css';

/**
 * Presentation for the console area in Ustaad workspaces (task 7.10): a labelled tab strip above
 * Velxio's own console content, which is passed in as children and not reimplemented.
 * "Output" is the compile output shown here; "Serial monitor" toggles Velxio's serial panel.
 */
export function ConsoleDock({ children }: { children: ReactNode }) {
  const { t } = useUstaadT();
  const setConsoleOpen = useUstaadLayoutStore((s) => s.setConsoleOpen);
  const errors = useCompileLogsStore((s) => s.logs.filter((l) => l.type === 'error').length);
  const serialOpen = useSimulatorStore((s) => s.serialMonitorOpen);
  const toggleSerial = useSimulatorStore((s) => s.toggleSerialMonitor);
  return (
    <section className="u-dock" aria-label={t('workspace.console.region')} data-testid="console-dock">
      <div className="u-dock__bar">
        <div className="u-dock__tabs" role="group" aria-label={t('workspace.console.tabs')}>
          <span className="u-dock__tab u-dock__tab--active" aria-current="true">
            {t('workspace.console.output')}
            {errors > 0 && (
              <span className="u-dock__badge" aria-label={t('workspace.console.errorCount', { count: errors })}>
                {errors}
              </span>
            )}
          </span>
          <button
            type="button"
            className="u-dock__tab u-dock__tab--btn"
            aria-pressed={serialOpen}
            onClick={toggleSerial}
            data-testid="dock-serial"
          >
            {t('workspace.console.serial')}
          </button>
        </div>
        <button
          type="button"
          className="u-dock__collapse"
          onClick={() => setConsoleOpen(false)}
          aria-label={t('workspace.console.collapse')}
          title={t('workspace.console.collapse')}
          data-testid="dock-collapse"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      </div>
      <div className="u-dock__body">{children}</div>
    </section>
  );
}
