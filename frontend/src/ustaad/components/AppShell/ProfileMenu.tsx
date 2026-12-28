import { ChevronDown, CircuitBoard, Info, LogIn, LogOut, RotateCcw, Settings } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useUstaadT } from '../../i18n/useUstaadT';
import { NAV_ITEMS, SIMULATOR_ITEM } from './navConfig';
import { PopoverMenu, type MenuItem } from './PopoverMenu';
import { learningSimulatorPath } from '../../services/learningSimulator';

/** Up to two initials from a display name. No photos or placeholder avatars. */
export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = Array.from(parts[0])[0] ?? '';
  const last = parts.length > 1 ? (Array.from(parts[parts.length - 1])[0] ?? '') : '';
  return (first + last).toLocaleUpperCase();
}

export interface ProfileMenuProps {
  /** Display name from the progress profile. "Learner" is used when absent. */
  displayName?: string;
  accountEmail?: string;
  accountStatus?: 'saved' | 'offline' | 'saving';
  onSignIn?: () => void;
  onSignOut?: () => void;
}

/** Profile menu. Items are limited to destinations that exist today. */
export function ProfileMenu({ displayName, accountEmail, accountStatus, onSignIn, onSignOut }: ProfileMenuProps) {
  const { t } = useUstaadT();
  const navigate = useNavigate();
  const name = displayName?.trim() || t('profile.learner');
  const avail = (id: string) => NAV_ITEMS.find((i) => i.id === id && i.available);

  const items: MenuItem[] = [];
  if (onSignIn) items.push({ id: 'sign-in', label: t('profile.signIn'), icon: <LogIn size={16} />, onSelect: onSignIn });
  if (avail('settings')) {
    items.push({ id: 'settings', label: t('nav.settings'), icon: <Settings size={16} />, onSelect: () => navigate('/settings') });
  }
  if (avail('about')) {
    items.push({ id: 'about', label: t('nav.about'), icon: <Info size={16} />, onSelect: () => navigate('/about') });
  }
  items.push({
    id: 'replay-onboarding',
    label: t('profile.replayOnboarding'),
    icon: <RotateCcw size={16} />,
    onSelect: () => navigate('/onboarding?replay=1'),
  });
  if (onSignOut) items.push({ id: 'sign-out', label: t('profile.signOut'), icon: <LogOut size={16} />, onSelect: onSignOut });
  items.push({
    id: 'simulator',
    label: t(SIMULATOR_ITEM.labelKey),
    icon: <CircuitBoard size={16} />,
    onSelect: () => navigate(learningSimulatorPath()),
  });

  return (
    <PopoverMenu
      // The button is named by its content: the visible name, then "Profile menu" for screen readers (WCAG 2.5.3).
      label={t('profile.menu')}
      nameFromContent
      triggerClassName="u-profile"
      items={items}
      header={
        <div className="u-profile__head">
          <span className="u-avatar u-avatar--lg" aria-hidden="true">{initialsOf(name)}</span>
          <div className="u-profile__meta">
            <div className="u-profile__name">{name}</div>
            {accountEmail && <div className="u-profile__note">{accountEmail}</div>}
            <div className="u-profile__note">{accountStatus
              ? t(accountStatus === 'offline' ? 'profile.syncOffline' : accountStatus === 'saving' ? 'profile.syncSaving' : 'profile.syncSaved')
              : t('profile.storedOnDevice')}</div>
          </div>
        </div>
      }
      trigger={
        <>
          <span className="u-avatar" aria-hidden="true">{initialsOf(name)}</span>
          <span className="u-profile__label">{name}</span>
          <span className="u-pop__sr">{`, ${t('profile.menu')}`}</span>
          <ChevronDown size={14} className="u-profile__chev" aria-hidden="true" />
        </>
      }
    />
  );
}
