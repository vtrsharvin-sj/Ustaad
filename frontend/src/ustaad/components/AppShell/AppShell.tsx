import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useUstaadT } from '../../i18n/useUstaadT';
import { ErrorBoundary } from '../ErrorBoundary';
import { UstaadProviders } from '../UstaadProviders';
import { Drawer } from './Drawer';
import { OfflineBanner } from './OfflineBanner';
import { RecoveryBanner } from './RecoveryBanner';
import { SideNav } from './SideNav';
import { StorageBanner } from './StorageBanner';
import { TopBar } from './TopBar';
import './AppShell.css';

function ShellFrame({ children }: { children?: ReactNode }) {
  const { t, lng } = useUstaadT();
  const { pathname } = useLocation();
  const [drawer, setDrawer] = useState(false);
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);
  const wide = useMediaQuery('(min-width: 768px)');

  // Close the drawer if the viewport grows past the mobile breakpoint.
  useEffect(() => {
    if (wide) setDrawer(false);
  }, [wide]);

  // After a route change, move focus to the page so keyboard and screen-reader users start there.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    main.current?.focus({ preventScroll: true });
  }, [pathname]);

  return (
    <div className="u-root u-shell">
      <a
        className="u-skip"
        href="#u-main"
        onClick={(e) => {
          e.preventDefault();
          main.current?.focus();
        }}
      >
        {t('nav.skipToContent')}
      </a>
      <SideNav />
      <div className="u-shell__body">
        <TopBar onOpenMenu={() => setDrawer(true)} />
        <OfflineBanner />
        <StorageBanner />
        <RecoveryBanner />
        <main id="u-main" ref={main} tabIndex={-1} className="u-main">
          <ErrorBoundary key={pathname} label={t('app.name')}>
            {import.meta.env.MODE === 'pages' && !import.meta.env.VITE_API_BASE && (
              <aside className="u-demo-note">
                {lng.startsWith('hi') ? 'वेब डेमो · मूल Arduino उदाहरण चलाएँ। AI, ESP32 और बदले हुए कोड के लिए सर्वर चाहिए।'
                  : lng.startsWith('ta') ? 'இணைய முன்னோட்டம் · அசல் Arduino எடுத்துக்காட்டுகளை இயக்கலாம். AI, ESP32 மற்றும் மாற்றிய நிரலுக்குச் சேவையகம் தேவை.'
                  : 'Web demo · Run original Arduino starters here. AI, ESP32 and edited code require a server.'}
              </aside>
            )}
            {children ?? <Outlet />}
          </ErrorBoundary>
        </main>
      </div>
      <Drawer open={drawer && !wide} onClose={() => setDrawer(false)} />
    </div>
  );
}

/**
 * Layout route for every Ustaad page: sidebar (rail on tablets, drawer on phones), top bar,
 * banners and the page outlet. It mounts Ustaad's i18n scope and the toast host, so Velxio's
 * own routes are unaffected.
 */
export function AppShell({ children }: { children?: ReactNode } = {}) {
  return (
    <UstaadProviders>
      <ShellFrame>{children}</ShellFrame>
    </UstaadProviders>
  );
}

export default AppShell;
