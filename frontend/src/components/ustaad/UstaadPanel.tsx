/**
 * UstaadPanel.tsx: compatibility entry for the tutor.
 *
 * The panel itself is src/ustaad/components/Tutor/TutorPanel.tsx. This file keeps the old import path
 * (`UstaadAIPanel`, used by the lesson workspace) and the `UstaadMount` that docks the tutor on the right of
 * Velxio's /editor page. Workspace routes host the tutor inside WorkspaceLayout and do not use the dock.
 */
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { I18nextProvider } from 'react-i18next';
import { ErrorBoundary } from '../../ustaad/components/ErrorBoundary';
import { InterimLessonPickerHost } from '../../ustaad/components/InterimLessonPicker';
import { ProgressNotifier } from '../../ustaad/components/ProgressNotifier';
import { PANEL_WIDTH, TutorPanel } from '../../ustaad/components/Tutor/TutorPanel';
import { NotificationHost } from '../../ustaad/design/components/NotificationHost';
import { ustaadI18n } from '../../ustaad/i18n/instance';

export { PANEL_WIDTH };
/** The tutor panel (same props as before: `fill` for the workspace column, `onClose` for the dock). */
export const UstaadAIPanel = TutorPanel;

function onEditorPage(): boolean {
  // Workspace routes host the tutor inside WorkspaceLayout; the fixed dock is for /editor only.
  if (document.querySelector('[data-ustaad-workspace-layout]')) return false;
  return !!document.querySelector('[data-velxio-slot="agent-chat"]');
}

export const UstaadMount: React.FC = () => {
  const [open, setOpen] = useState(() => localStorage.getItem('ustaad-panel') !== 'closed');
  const [inEditor, setInEditor] = useState(onEditorPage);

  // Velxio is a single-page app: watch for the editor page appearing/disappearing.
  useEffect(() => {
    const check = () => setInEditor(onEditorPage());
    const obs = new MutationObserver(check);
    obs.observe(document.body, { childList: true, subtree: true });
    check();
    return () => obs.disconnect();
  }, []);

  // A lesson being picked always brings the panel back.
  useEffect(() => {
    const on = () => { setOpen(true); localStorage.setItem('ustaad-panel', 'open'); };
    window.addEventListener('ustaad:lesson-loaded', on);
    return () => window.removeEventListener('ustaad:lesson-loaded', on);
  }, []);

  const docked = inEditor && open;
  useEffect(() => {
    document.body.classList.toggle('ustaad-docked', docked);
    document.body.style.setProperty('--ustaad-panel-width', `${PANEL_WIDTH}px`);
    // Velxio's canvas measures itself on resize; tell it the space changed.
    window.dispatchEvent(new Event('resize'));
  }, [docked]);

  const setOpenPersist = (v: boolean) => { setOpen(v); localStorage.setItem('ustaad-panel', v ? 'open' : 'closed'); };

  if (!inEditor) return null;
  return createPortal(
    <>
      {/* /editor has no Ustaad shell, so it mounts the notification host (XP awards, save errors) itself. */}
      <I18nextProvider i18n={ustaadI18n}><NotificationHost /><ProgressNotifier /></I18nextProvider>
      <ErrorBoundary label="Topic picker"><InterimLessonPickerHost /></ErrorBoundary>
      {open
        ? <div className="ustaad-dock"><ErrorBoundary label="Ustaad tutor"><TutorPanel onClose={() => setOpenPersist(false)} /></ErrorBoundary></div>
        : <button className="ustaad-toggle-btn" onClick={() => setOpenPersist(true)}>🧑‍🏫 Ustaad AI</button>}
    </>,
    document.body,
  );
};
