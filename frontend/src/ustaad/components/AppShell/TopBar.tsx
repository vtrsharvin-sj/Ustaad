import { Menu, Moon, Sun } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { Logo } from '../../design/brand/Logo';
import { IconButton } from '../../design/components/IconButton';
import { useDisplayName, useResolvedTheme } from '../../hooks/useShellState';
import { useUstaadT } from '../../i18n/useUstaadT';
import { LanguageSelect } from './LanguageSelect';
import { NAV_ITEMS, SIMULATOR_ITEM } from './navConfig';
import { ProfileMenu } from './ProfileMenu';
import { TeacherBadge } from './TeacherBadge';
import { AccountControl } from '../AuthRoot';

export interface TopBarProps {
  onOpenMenu: () => void;
}

/**
 * Top bar. At 768px and up it shows the current section name on the left; below 768px it shows
 * the menu button and the logo instead. Language, theme and profile are on the right.
 */
export function TopBar({ onOpenMenu }: TopBarProps) {
  const { t } = useUstaadT();
  const { pathname } = useLocation();
  const [theme, setTheme] = useResolvedTheme();
  const displayName = useDisplayName();

  const here = [...NAV_ITEMS, { ...SIMULATOR_ITEM, available: true }].find(
    (i) => i.available && (i.path === '/' ? pathname === '/' : pathname === i.path || pathname.startsWith(`${i.path}/`)),
  );

  return (
    <header className="u-top">
      <button
        type="button"
        className="uc-iconbtn u-top__menu"
        aria-label={t('nav.openMenu')}
        onClick={onOpenMenu}
      >
        <Menu size={20} aria-hidden="true" />
      </button>
      <Link to="/" aria-label={t('app.name')} className="u-top__brand u-side__logo">
        <Logo variant="full" size={26} />
      </Link>
      <span className="u-top__title">{here ? t(here.labelKey) : ''}</span>
      <span className="u-top__spacer" />
      <TeacherBadge />
      <LanguageSelect />
      <IconButton
        label={theme === 'dark' ? t('theme.toLight') : t('theme.toDark')}
        icon={theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
      />
      <AccountControl />
      <ProfileMenu displayName={displayName} />
    </header>
  );
}
