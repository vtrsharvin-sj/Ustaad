import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { ArrowLeft, Eye, HelpCircle, Maximize2, Minimize, Minimize2, Moon, Play, RotateCcw, Settings, Square, Sun, Volume2, VolumeX } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Logo } from '../../design/brand/Logo';
import { Button } from '../../design/components/Button';
import { IconButton } from '../../design/components/IconButton';
import { ProgressBar } from '../../design/components/Progress';
import { subscribeEditorCommands } from '../../../lib/editorCommands';
import { useSimulatorStore } from '../../../store/useSimulatorStore';
import type { LessonV2 } from '../../core/types';
import { useLessonSession } from '../../hooks/useLessonSession';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { usePrefs } from '../../hooks/usePrefs';
import { useResolvedTheme } from '../../hooks/useShellState';
import { useUstaadT } from '../../i18n/useUstaadT';
import { localizeLesson } from '../../lessons/localize';
import { editorActions } from '../../services/editorActions';
import { LanguageSelect } from '../AppShell/LanguageSelect';
import { PopoverMenu, type MenuItem } from '../AppShell/PopoverMenu';
import '../AppShell/AppShell.css';
import './Workspace.css';
import { activityAt, nextActivity } from './activity';
import { Breadcrumb } from './Breadcrumb';
import { FocusModeToggle, FullscreenToggle, useFocusMode, useFullscreen } from './FocusMode';
import { HelpDialog } from './HelpDialog';
import { SaveStatus } from './SaveStatus';

export interface WorkspaceTopBarProps {
  /** Topic and step to show. Defaults to the active lesson session. */
  lesson?: LessonV2 | null;
  step?: number;
  /** Completed steps for the progress bar when `lesson` is given explicitly. Defaults to `step`. */
  doneCount?: number;
  /** Where Back goes. Defaults to the dashboard. */
  backTo?: string;
  /** Mode switch (built in task 7.6). Nothing is rendered when absent. */
  modeSlot?: ReactNode;
  /** Panel toggles (Files, Code, Console), shown on the second line on wide screens. */
  panelsSlot?: ReactNode;
  /** Omit the Run/Stop button (Advanced mode shows Velxio's own toolbar instead). */
  hideRun?: boolean;
  /** Adds Reset topic to the settings menu. The caller shows the confirmation. */
  onResetTopic?: () => void;
}

/** True while the editor's Run command is registered (the editor has mounted). */
function useEditorReady(): boolean {
  return useSyncExternalStore(subscribeEditorCommands, () => editorActions.isReady(), () => false);
}

function WorkspaceSettings({ includeHelp, onHelp, onResetTopic }: { includeHelp: boolean; onHelp: () => void; onResetTopic?: () => void }) {
  const { t } = useUstaadT();
  const [focusOn, setFocusOn] = useFocusMode();
  const fs = useFullscreen();
  const [theme, setTheme] = useResolvedTheme();
  const [prefs, updatePrefs] = usePrefs();
  const narration = prefs.narration.auto;
  const items: MenuItem[] = [
    {
      id: 'theme',
      label: theme === 'dark' ? t('theme.toLight') : t('theme.toDark'),
      icon: theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />,
      onSelect: () => setTheme(theme === 'dark' ? 'light' : 'dark'),
    },
    {
      id: 'narration',
      label: narration ? t('workspace.narrationOn') : t('workspace.narrationOff'),
      icon: narration ? <Volume2 size={16} /> : <VolumeX size={16} />,
      onSelect: () => updatePrefs({ narration: { ...prefs.narration, auto: !narration } }),
    },
  ];
  if (onResetTopic) {
    items.push({ id: 'reset', label: t('workspace.resetTopic'), icon: <RotateCcw size={16} />, onSelect: onResetTopic });
  }
  if (includeHelp) {
    // On a phone the two view toggles live here: the header row has no room for more buttons.
    items.push({
      id: 'focus',
      label: focusOn ? t('workspace.focus.exit') : t('workspace.focus.enter'),
      icon: focusOn ? <Minimize size={16} /> : <Eye size={16} />,
      onSelect: () => setFocusOn(!focusOn),
    });
    if (fs.supported) {
      items.push({
        id: 'fullscreen',
        label: fs.active ? t('workspace.fullscreen.exit') : t('workspace.fullscreen.enter'),
        icon: fs.active ? <Minimize2 size={16} /> : <Maximize2 size={16} />,
        onSelect: fs.toggle,
      });
    }
    items.push({ id: 'help', label: t('workspace.helpLabel'), icon: <HelpCircle size={16} />, onSelect: onHelp });
  }
  return (
    <PopoverMenu
      label={t('workspace.settings')}
      triggerClassName="u-chip u-chip--icon"
      items={items}
      trigger={<Settings size={18} aria-hidden="true" />}
    />
  );
}

/** Workspace header: where you are, what to do now and next, step progress, Run/Stop, language, help, settings. */
export function WorkspaceTopBar({ lesson: lessonProp, step: stepProp, doneCount, backTo = '/', modeSlot, panelsSlot, hideRun, onResetTopic }: WorkspaceTopBarProps) {
  const { t, lng } = useUstaadT();
  const session = useLessonSession();
  const explicit = lessonProp !== undefined;
  const lesson = explicit ? lessonProp : session.lesson;
  const step = explicit ? (stepProp ?? 0) : session.step;
  const total = lesson?.steps.length ?? 0;
  const completed = explicit
    ? Math.min(doneCount ?? step, total)
    : session.machine.done.filter(Boolean).length;
  const current = Math.min(step + 1, total);
  const loading = !explicit && session.status === 'loading';

  const running = useSimulatorStore((s) => s.running);
  const ready = useEditorReady();
  const [helpOpen, setHelpOpen] = useState(false);
  const wide = useMediaQuery('(min-width: 1024px)');
  const phone = useMediaQuery('(max-width: 767px)');
  const [focusMode] = useFocusMode();
  const showMeta = !!lesson && !phone;

  const activity = lesson ? activityAt(lesson, step) : null;
  const next = lesson ? nextActivity(lesson, step) : null;
  const tagline = lesson ? localizeLesson(lesson, lng).tagline : '';
  const stepText = t('lesson.stepProgress', { current, total });

  const runButton = running ? (
    <Button
      variant="secondary"
      className="u-ws__run"
      data-ustaad-target="stop"
      aria-label={t('workspace.stop')}
      onClick={() => editorActions.stop()}
      leadingIcon={<Square size={16} />}
    >
      <span className="u-ws__run-text">{t('workspace.stop')}</span>
    </Button>
  ) : (
    <Button
      variant="primary"
      className="u-ws__run"
      data-ustaad-target="run"
      disabled={!ready}
      title={ready ? undefined : t('workspace.runNotReady')}
      aria-label={t('workspace.run')}
      onClick={() => editorActions.run()}
      leadingIcon={<Play size={16} />}
    >
      <span className="u-ws__run-text">{t('workspace.run')}</span>
    </Button>
  );

  return (
    <header className="u-ws" data-testid="workspace-topbar">
      <div className="u-ws__row">
        <Link to={backTo} className="u-ws__back" aria-label={t('workspace.back')} title={t('workspace.back')}>
          <ArrowLeft size={18} aria-hidden="true" />
          <span className="u-ws__back-text">{t('workspace.back')}</span>
        </Link>
        <span className="u-ws__logo" aria-hidden="true">
          <Logo variant="mark" size={28} />
        </span>
        <div className="u-ws__crumb">
          {loading ? <span className="u-ws__loading">{t('workspace.loading')}</span> : <Breadcrumb lesson={lesson} compact={phone} />}
        </div>
        <div className="u-ws__actions">
        {lesson && !phone && (
          <div className="u-ws__progress">
            <ProgressBar
              size="sm"
              tone="accent"
              value={completed}
              max={Math.max(total, 1)}
              label={stepText}
              valueText={stepText}
            />
            <span className="u-ws__progress-text">{stepText}</span>
          </div>
        )}
        <SaveStatus />
        {!hideRun && runButton}
        {modeSlot && !phone && <div className="u-ws__mode" aria-label={t('workspace.modeSlot')}>{modeSlot}</div>}
        <LanguageSelect />
        {!phone && <FocusModeToggle />}
        {!phone && <FullscreenToggle />}
        {!phone && (
          <IconButton label={t('workspace.helpLabel')} icon={<HelpCircle size={18} />} onClick={() => setHelpOpen(true)} />
        )}
        <WorkspaceSettings includeHelp={phone} onHelp={() => setHelpOpen(true)} onResetTopic={onResetTopic} />
        </div>
      </div>

      {lesson && !focusMode && (
        <div className={phone ? 'u-ws__meta u-ws__meta--phone' : 'u-ws__meta'}>
          {phone ? (
            <>
              <span className="u-ws__meta-step">{stepText}</span>
              {activity && <span className="u-ws__meta-now">{t(`workspace.activity.${activity}`)}</span>}
            </>
          ) : null}
          {showMeta && (
            <>
              <span className="u-ws__meta-learning" title={tagline}>
                <span className="u-ws__meta-label">{t('workspace.learning')}:</span> {tagline}
              </span>
              {activity && (
                <span className="u-ws__meta-now">
                  <span className="u-ws__meta-label">{t('workspace.now')}:</span> {t(`workspace.activity.${activity}`)}
                </span>
              )}
              {wide && next && (
                <span className="u-ws__meta-next">
                  <span className="u-ws__meta-label">{t('workspace.next')}:</span> {t(`workspace.activity.${next}`)}
                </span>
              )}
            </>
          )}
          {!phone && panelsSlot && <div className="u-ws__panels">{panelsSlot}</div>}
          {phone && modeSlot && <div className="u-ws__mode u-ws__mode--m" aria-label={t('workspace.modeSlot')}>{modeSlot}</div>}
          {phone && lesson && (
            <span className="u-ws__bar-m" aria-hidden="true">
              <span style={{ width: `${total ? (completed / total) * 100 : 0}%` }} />
            </span>
          )}
        </div>
      )}

      <HelpDialog open={helpOpen} onClose={() => setHelpOpen(false)} lesson={lesson ?? null} step={step} />
    </header>
  );
}
