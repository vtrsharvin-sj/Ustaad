import {
  CircuitBoard,
  FlaskConical,
  FolderOpen,
  Info,
  LayoutDashboard,
  Route as RouteIcon,
  Settings,
  Trophy,
  type LucideIcon,
} from 'lucide-react';
import { isShellPath } from '../../routes';

export interface NavItem {
  id: string;
  path: string;
  /** i18n key under `nav.` */
  labelKey: string;
  icon: LucideIcon;
  /** Where the item sits in the sidebar. */
  group: 'primary' | 'footer';
  /** True when the route is registered. Items whose page does not exist yet are not rendered. */
  available: boolean;
}

const item = (
  id: string,
  path: string,
  labelKey: string,
  icon: LucideIcon,
  group: NavItem['group'] = 'primary',
): NavItem => ({ id, path, labelKey, icon, group, available: isShellPath(path) });

/** Every planned nav destination. `available` is derived from the route table in `../../routes`. */
export const NAV_ITEMS: NavItem[] = [
  item('dashboard', '/', 'nav.dashboard', LayoutDashboard),
  item('learn', '/learn', 'nav.learningPath', RouteIcon),
  item('projects', '/projects', 'nav.projects', FolderOpen),
  item('playground', '/playground', 'nav.playground', CircuitBoard),
  item('concept-lab', '/concept-lab', 'nav.conceptLab', FlaskConical),
  item('achievements', '/achievements', 'nav.achievements', Trophy),
  item('settings', '/settings', 'nav.settings', Settings),
  item('about', '/about', 'nav.about', Info, 'footer'),
];

/** The Velxio simulator, always available. */
export const SIMULATOR_ITEM = { id: 'simulator', path: '/editor', labelKey: 'nav.openSimulator', icon: CircuitBoard } as const;

export const visibleNav = (group: NavItem['group'], items: NavItem[] = NAV_ITEMS): NavItem[] =>
  items.filter((i) => i.group === group && i.available);
