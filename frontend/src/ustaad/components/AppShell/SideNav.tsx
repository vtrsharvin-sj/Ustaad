import type { ReactElement } from 'react';
import { ArrowUpRight, LogIn } from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import { Logo } from '../../design/brand/Logo';
import { Tooltip } from '../../design/components/Tooltip';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useUstaadT } from '../../i18n/useUstaadT';
import { SIMULATOR_ITEM, visibleNav, type NavItem } from './navConfig';
import { learningSimulatorPath } from '../../services/learningSimulator';
import { useAccountProfile } from '../AuthRoot';

/** Icon rail range: labels collapse into tooltips. */
export const RAIL_QUERY = '(min-width: 768px) and (max-width: 1023px)';

interface NavLinksProps {
  /** Icon-only presentation with tooltips (768-1023px). */
  rail?: boolean;
  /** Called after a link is activated (the drawer closes itself with this). */
  onNavigate?: () => void;
  items?: NavItem[];
}

function withTip(rail: boolean | undefined, label: string, node: ReactElement<Record<string, unknown>>) {
  return rail ? (
    <Tooltip content={label} placement="right" describe={false} delay={150}>
      {node}
    </Tooltip>
  ) : (
    node
  );
}

/** Primary and footer navigation. Shared by the sidebar, the rail and the drawer. */
export function NavLinks({ rail, onNavigate, items }: NavLinksProps) {
  const { t } = useUstaadT();
  const account = useAccountProfile();
  const primary = visibleNav('primary', items);
  const footer = visibleNav('footer', items);
  const SimIcon = SIMULATOR_ITEM.icon;

  const renderItem = (it: NavItem) => {
    const Icon = it.icon;
    const label = t(it.labelKey);
    return (
      <li key={it.id}>
        {withTip(
          rail,
          label,
          <NavLink
            to={it.path}
            end={it.path === '/'}
            onClick={onNavigate}
            aria-label={rail ? label : undefined}
            className={({ isActive }) => `u-nav__item${isActive ? ' is-active' : ''}`}
          >
            <Icon size={18} strokeWidth={2} className="u-nav__icon" aria-hidden="true" />
            <span className="u-nav__label">{label}</span>
          </NavLink>,
        )}
      </li>
    );
  };

  const simLabel = t(SIMULATOR_ITEM.labelKey);

  return (
    <div className="u-nav">
      <nav aria-label={t('nav.primary')} className="u-nav__main">
        <ul className="u-nav__list">
          {primary.map(renderItem)}
          {!account.signedIn && account.signIn && primary.some(item => item.id === 'settings') && (
            <li>
              {withTip(rail, t('profile.signIn'), (
                <button type="button" className="u-nav__item u-nav__item--signin"
                  aria-label={rail ? t('profile.signIn') : undefined}
                  onClick={() => { onNavigate?.(); account.signIn?.(); }}>
                  <LogIn size={18} className="u-nav__icon" aria-hidden="true" />
                  <span className="u-nav__label">{t('profile.signIn')}</span>
                </button>
              ))}
            </li>
          )}
        </ul>
      </nav>
      <div className="u-nav__foot">
        <ul className="u-nav__list">
          <li>
            {withTip(
              rail,
              simLabel,
              <Link
                to={learningSimulatorPath()}
                onClick={onNavigate}
                aria-label={rail ? simLabel : undefined}
                className="u-nav__item u-nav__item--tool"
              >
                <SimIcon size={18} strokeWidth={2} className="u-nav__icon" aria-hidden="true" />
                <span className="u-nav__label">{simLabel}</span>
                <ArrowUpRight size={14} className="u-nav__end" aria-hidden="true" />
              </Link>,
            )}
          </li>
          {footer.map(renderItem)}
        </ul>
      </div>
    </div>
  );
}

/** Persistent sidebar (>=1024px) that becomes a 64px icon rail at 768-1023px. Hidden below 768px. */
export function SideNav() {
  const { t } = useUstaadT();
  const rail = useMediaQuery(RAIL_QUERY);
  return (
    <aside className="u-side">
      <div className="u-side__brand">
        <Link to="/" aria-label={t('app.name')} className="u-side__logo">
          {rail ? <Logo variant="mark" size={30} /> : <Logo variant="full" size={28} />}
        </Link>
      </div>
      <NavLinks rail={rail} />
    </aside>
  );
}
