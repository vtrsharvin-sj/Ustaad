// Focus mode and fullscreen controls (task 7.9).
// Focus mode hides the explorer, the console and the header's second line. It lasts for the browser session.
// Fullscreen uses the Fullscreen API (with the WebKit-prefixed fallback) and renders nothing where it is unsupported.
import { useCallback, useEffect, useState } from 'react';
import { Eye, Maximize2, Minimize2, Minimize } from 'lucide-react';
import { IconButton } from '../../design/components/IconButton';
import { useUstaadT } from '../../i18n/useUstaadT';
import { useUstaadLayoutStore } from '../../stores/useUstaadLayoutStore';

type FsDoc = Document & {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };

export function fullscreenSupported(doc: Document = document): boolean {
  const d = doc as FsDoc;
  const el = doc.documentElement as FsEl;
  return (
    (d.fullscreenEnabled === true && typeof el.requestFullscreen === 'function') ||
    (d.webkitFullscreenEnabled === true && typeof el.webkitRequestFullscreen === 'function')
  );
}

export function useFullscreen(): { supported: boolean; active: boolean; toggle: () => void } {
  const supported = fullscreenSupported();
  const read = () => {
    const d = document as FsDoc;
    return !!(d.fullscreenElement ?? d.webkitFullscreenElement);
  };
  const [active, setActive] = useState(read);
  useEffect(() => {
    const on = () => setActive(read());
    document.addEventListener('fullscreenchange', on);
    document.addEventListener('webkitfullscreenchange', on);
    return () => {
      document.removeEventListener('fullscreenchange', on);
      document.removeEventListener('webkitfullscreenchange', on);
    };
  }, []);
  const toggle = useCallback(() => {
    const d = document as FsDoc;
    const el = document.documentElement as FsEl;
    try {
      if (read()) {
        void (d.exitFullscreen?.() ?? d.webkitExitFullscreen?.());
      } else {
        void (el.requestFullscreen?.() ?? el.webkitRequestFullscreen?.());
      }
    } catch {
      /* the browser refused (no user gesture, policy): the state simply does not change */
    }
  }, []);
  return { supported, active, toggle };
}

export function useFocusMode(): [boolean, (v: boolean) => void] {
  const on = useUstaadLayoutStore((s) => s.focusMode);
  const set = useUstaadLayoutStore((s) => s.setFocusMode);
  return [on, set];
}

/** Toggle button for the top bar. */
export function FocusModeToggle() {
  const { t } = useUstaadT();
  const [on, set] = useFocusMode();
  return (
    <IconButton
      label={on ? t('workspace.focus.exit') : t('workspace.focus.enter')}
      icon={on ? <Minimize size={18} /> : <Eye size={18} />}
      aria-pressed={on}
      data-testid="focus-toggle"
      onClick={() => set(!on)}
    />
  );
}

/** Fullscreen button. Not rendered when the browser cannot do fullscreen. */
export function FullscreenToggle() {
  const { t } = useUstaadT();
  const fs = useFullscreen();
  if (!fs.supported) return null;
  return (
    <IconButton
      label={fs.active ? t('workspace.fullscreen.exit') : t('workspace.fullscreen.enter')}
      icon={fs.active ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
      aria-pressed={fs.active}
      data-testid="fullscreen-toggle"
      onClick={fs.toggle}
    />
  );
}
