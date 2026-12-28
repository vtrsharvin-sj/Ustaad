import type React from 'react';
import { GraduationCap } from 'lucide-react';
import { useUstaadT } from '../../i18n/useUstaadT';
import { useTeacherMode } from '../../services/teacherMode';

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
