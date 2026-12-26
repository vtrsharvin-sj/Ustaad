import type React from 'react';
import { GraduationCap } from 'lucide-react';
import { useUstaadT } from '../../i18n/useUstaadT';
import { useTeacherMode } from '../../services/teacherMode';
import type { MenuItem } from './PopoverMenu';

// Every export below is chosen with `import.meta.env.DEV` at module level, so production builds
// drop the dev implementations (and teacherMode.ts with them).

function TeacherBadgeDev() {
  const { t } = useUstaadT();
  const [on] = useTeacherMode();
  if (!on) return null;
  return (
    <span className="u-teacher-badge" data-testid="ustaad-teacher-badge">
      <GraduationCap size={14} aria-hidden="true" />
      {t('teacher.badge')}
    </span>
  );
}

/** Shown in the top bar while Teacher mode is on. Renders nothing in production builds. */
export const TeacherBadge: () => React.ReactElement | null = import.meta.env.DEV ? TeacherBadgeDev : () => null;

function useTeacherMenuItemsDev(): { items: MenuItem[]; heading: string | null } {
  const { t } = useUstaadT();
  const [on, set, allowed] = useTeacherMode();
  if (!allowed) return { items: [], heading: null };
  return {
    heading: t('developer.section'),
    items: [
      {
        id: 'teacher-mode',
        label: on ? t('developer.teacherOff') : t('developer.teacherOn'),
        icon: <GraduationCap size={16} />,
        checked: on,
        onSelect: () => set(!on),
      },
    ],
  };
}

/** "Developer" menu entries for the profile menu. Empty in production builds. */
// TODO(15.8): move this toggle into the Settings page.
export const useTeacherMenuItems: () => { items: MenuItem[]; heading: string | null } = import.meta.env.DEV
  ? useTeacherMenuItemsDev
  : () => ({ items: [], heading: null });

