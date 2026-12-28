// Composes an Ustaad workspace: [main area (EditorPage) | splitter | tutor panel] as a real flex row,
// plus collapse controls for the explorer, editor and console. Replaces the fixed-position tutor dock
// on workspace routes. The tutor width and panel states live in useUstaadLayoutStore (persisted).
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Code2, FolderTree, PanelsTopLeft, SquareTerminal } from 'lucide-react';
import { PopoverMenu } from '../AppShell/PopoverMenu';
import { defaultMobileTab, layoutFor, layoutForTopic, tutorWidthFor } from '../../core/layout';
import type { TopicKind, ViewportClass, WorkspaceMode } from '../../core/layout';
import type { StepType } from '../../core/types';
import { useUstaadT } from '../../i18n/useUstaadT';
import {
  TUTOR_WIDTH_DEFAULT,
  TUTOR_WIDTH_MAX,
  TUTOR_WIDTH_MIN,
  useUstaadLayoutStore,
} from '../../stores/useUstaadLayoutStore';
import { loadPrefs } from '../../services/storage/prefs';
import { MOBILE_MAIN_PANEL_ID, MOBILE_TUTOR_PANEL_ID, MobileTabs, mobileTabId, useTutorBadge } from './MobileTabs';
import { SplitPane } from './SplitPane';
import './Panels.css';

/** Minimum width kept for the main (editor and canvas) area when the tutor grows. */
const MAIN_MIN_PX = 360;

export function viewportClassFor(width: number): ViewportClass {
  return width < 768 ? 'mobile' : width < 1024 ? 'tablet' : 'desktop';
}

function useViewportClass(): ViewportClass {
  const [vc, setVc] = useState<ViewportClass>(() =>
    viewportClassFor(typeof window === 'undefined' ? 1280 : window.innerWidth),
  );
  useEffect(() => {
    const on = () => setVc(viewportClassFor(window.innerWidth));
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return vc;
}

/** Velxio's canvas measures itself on window resize; tell it the available space changed. */
const notifyResize = () => window.dispatchEvent(new Event('resize'));

export interface WorkspaceLayoutProps {
  mode: WorkspaceMode;
  /** Current step type. When set (beginner mode) its layout defaults are applied on change. */
  stepType?: StepType;
  /** Identifies the topic; a change forgets the learner's manual-resize override. */
  topicKey?: string;
  main: ReactNode;
  tutor: ReactNode;
  /** Kind of the open topic: picks the editor and tutor-width defaults and the mobile tab the topic opens on. */
  topicKind?: TopicKind;
  /** Show the explorer / editor / console collapse buttons. Default true. */
  showPanelControls?: boolean;
}

export function PanelControls({ compact = false }: { compact?: boolean }) {
  const { t } = useUstaadT();
  const explorerCollapsed = useUstaadLayoutStore((s) => s.explorerCollapsed);
  const editorCollapsed = useUstaadLayoutStore((s) => s.editorCollapsed);
  const consoleOpen = useUstaadLayoutStore((s) => s.consoleOpen);
  const setExplorerCollapsed = useUstaadLayoutStore((s) => s.setExplorerCollapsed);
  const setEditorCollapsed = useUstaadLayoutStore((s) => s.setEditorCollapsed);
  const setConsoleOpen = useUstaadLayoutStore((s) => s.setConsoleOpen);

  const items = [
    { id: 'explorer', name: t('panels.explorer'), icon: <FolderTree size={16} />, shown: !explorerCollapsed && !editorCollapsed,
      toggle: () => setExplorerCollapsed(!explorerCollapsed), disabled: editorCollapsed },
    { id: 'editor', name: t('panels.editor'), icon: <Code2 size={16} />, shown: !editorCollapsed,
      toggle: () => setEditorCollapsed(!editorCollapsed), disabled: false },
    { id: 'console', name: t('panels.console'), icon: <SquareTerminal size={16} />, shown: consoleOpen && !editorCollapsed,
      toggle: () => setConsoleOpen(!consoleOpen), disabled: editorCollapsed },
  ];
  if (compact) return (
    <PopoverMenu
      label={t('panels.toolbar')}
      triggerClassName="u-chip u-chip--icon"
      trigger={<PanelsTopLeft size={16} aria-hidden="true" />}
      items={items.filter(it => !it.disabled).map(it => ({
        id: it.id,
        label: t(it.shown ? 'panels.hide' : 'panels.show', { name: it.name }),
        icon: it.icon,
        onSelect: it.toggle,
      }))}
    />
  );
  return (
    <div className="uws-controls" role="toolbar" aria-label={t('panels.toolbar')}>
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          className="uws-ctl"
          data-panel={it.id}
          aria-pressed={it.shown}
          aria-label={t(it.shown ? 'panels.hide' : 'panels.show', { name: it.name })}
          title={t(it.shown ? 'panels.hide' : 'panels.show', { name: it.name })}
          disabled={it.disabled}
          onClick={it.toggle}
        >
          <span aria-hidden="true" className="uws-ctl-icon">{it.icon}</span>
          <span className="uws-ctl-text">{it.name}</span>
        </button>
      ))}
    </div>
  );
}

export function WorkspaceLayout({
  mode,
  stepType,
  topicKey,
  topicKind,
  main,
  tutor,
  showPanelControls = true,
}: WorkspaceLayoutProps) {
  const { t } = useUstaadT();
  const rootRef = useRef<HTMLDivElement>(null);
  const viewport = useViewportClass();
  const tutorWidthPx = useUstaadLayoutStore((s) => s.tutorWidthPx);
  const setTutorWidthPx = useUstaadLayoutStore((s) => s.setTutorWidthPx);
  const [rootWidth, setRootWidth] = useState(0);
  const mobileTab = useUstaadLayoutStore((s) => s.mobileTab);
  const setMobileTab = useUstaadLayoutStore((s) => s.setMobileTab);
  const focusMode = useUstaadLayoutStore((s) => s.focusMode);
  const tutorBadge = useTutorBadge(mobileTab);
  const consoleBefore = useRef<boolean | null>(null);

  // Track the container width so the tutor can never squeeze the main area below MAIN_MIN_PX.
  useEffect(() => {
    const measure = () => setRootWidth(rootRef.current?.clientWidth ?? 0);
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  // A new topic forgets the manual override (it is never persisted).
  useEffect(() => {
    useUstaadLayoutStore.getState().resetOverride();
  }, [topicKey]);

  // Step-driven defaults. Applied in memory only, and only while the learner has not resized or
  // collapsed a panel in this topic. The editor split width is defaulted only when never set.
  useEffect(() => {
    if (mode !== 'beginner' || !stepType) return;
    const st = useUstaadLayoutStore.getState();
    if (st.userOverride) return;
    const layout = topicKind
      ? layoutForTopic(topicKind, stepType, mode, viewport)
      : layoutFor(stepType, mode, viewport);
    if (!layout) return;
    const sizes = loadPrefs().panelSizes;
    const sized = 'editorWidthPct' in sizes;
    // Theory and assessment topics lead with the tutor, so it opens wider unless the learner chose a width.
    const tutorSized = typeof sizes.tutorWidthPx === 'number';
    st.applyDefaults({
      editorCollapsed: layout.editor === 'hidden',
      consoleOpen: layout.console === 'open' || (viewport === 'mobile' && st.mobileTab === 'console'),
      ...(layout.editor === 'split' && !sized ? { editorWidthPct: 40 } : {}),
      ...(topicKind && !tutorSized ? { tutorWidthPx: tutorWidthFor(topicKind, viewport) } : {}),
    });
    notifyResize();
  }, [mode, stepType, topicKey, topicKind, viewport]);

  const stacked = viewport === 'mobile';

  // Below 768px the topic opens on the tab that matches its kind.
  useEffect(() => {
    if (stacked && topicKind) setMobileTab(defaultMobileTab(topicKind));
  }, [stacked, topicKey, topicKind, setMobileTab]);

  // Keep the learner's chosen tab between instructions. Quizzes live in the tutor.
  useEffect(() => {
    if (stacked && stepType === 'quiz') setMobileTab('tutor');
  }, [stacked, topicKey, topicKind, stepType, setMobileTab]);

  // The Console tab shows the compile console, so it is opened while that tab is active and restored after.
  useEffect(() => {
    if (!stacked) return;
    const st = useUstaadLayoutStore.getState();
    if (mobileTab === 'console') {
      if (consoleBefore.current === null) consoleBefore.current = st.consoleOpen;
      st.applyDefaults({ consoleOpen: true });
    } else if (consoleBefore.current !== null) {
      st.applyDefaults({ consoleOpen: consoleBefore.current });
      consoleBefore.current = null;
    }
  }, [stacked, mobileTab]);

  // Hidden panels measure 0x0; the canvas and Monaco re-measure when a tab opens.
  useEffect(() => {
    if (stacked) notifyResize();
  }, [stacked, mobileTab]);

  const hardMax = rootWidth > 0 ? rootWidth - MAIN_MIN_PX : TUTOR_WIDTH_MAX;
  const max = Math.max(TUTOR_WIDTH_MIN, Math.min(TUTOR_WIDTH_MAX, hardMax));
  const width = Math.max(TUTOR_WIDTH_MIN, Math.min(max, tutorWidthPx));

  const reset = useCallback(() => setTutorWidthPx(TUTOR_WIDTH_DEFAULT), [setTutorWidthPx]);

  return (
    <div
      ref={rootRef}
      className="uws"
      data-ustaad-workspace-layout
      data-stacked={stacked ? 'true' : undefined}
      data-focus={focusMode ? 'true' : undefined}
      data-topic-kind={topicKind}
      data-mobile-tab={stacked ? mobileTab : undefined}
    >
      <div
        id={MOBILE_MAIN_PANEL_ID}
        className="uws-main"
        data-inactive={stacked && mobileTab === 'tutor' ? 'true' : undefined}
        role={stacked ? 'tabpanel' : undefined}
        aria-labelledby={stacked && mobileTab !== 'tutor' ? mobileTabId(mobileTab) : undefined}
      >
        {showPanelControls && !stacked && !focusMode && <PanelControls />}
        <div className="uws-main-body">{main}</div>
      </div>
      {!stacked && (
        <SplitPane
          value={width}
          min={TUTOR_WIDTH_MIN}
          max={max}
          onChange={setTutorWidthPx}
          onReset={reset}
          onCommit={notifyResize}
          label={t('panels.resizeTutor')}
          controls="uws-tutor"
        />
      )}
      <aside
        id={MOBILE_TUTOR_PANEL_ID}
        className="uws-tutor"
        data-ustaad-target="tutor"
        data-inactive={stacked && mobileTab !== 'tutor' ? 'true' : undefined}
        data-topic-kind={topicKind}
        role={stacked ? 'tabpanel' : undefined}
        aria-labelledby={stacked ? mobileTabId('tutor') : undefined}
        aria-label={stacked ? undefined : t('panels.tutor')}
        style={stacked ? undefined : { width }}
      >
        {tutor}
      </aside>
      {stacked && <MobileTabs value={mobileTab} onChange={setMobileTab} tutorBadge={tutorBadge} />}
    </div>
  );
}
