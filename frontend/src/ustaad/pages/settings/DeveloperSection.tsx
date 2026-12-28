import type React from 'react';
import { GraduationCap, Wrench } from 'lucide-react';
import { Button } from '../../design/components/Button';
import { useUstaadT } from '../../i18n/useUstaadT';
import { useTeacherMode } from '../../services/teacherMode';
import { Section } from './parts';

function DeveloperSectionDev() {
  const { t } = useUstaadT();
  const [on, set, allowed] = useTeacherMode();
  if (!allowed) return null;
  return (
    <Section id="developer" icon={<Wrench size={18} />} title={t('developer.section')}>
      <div className="u-set__actions">
        <Button
          leadingIcon={<GraduationCap size={16} />}
          aria-pressed={on}
          variant={on ? 'primary' : 'secondary'}
          onClick={() => set(!on)}
        >
          {on ? t('developer.teacherOff') : t('developer.teacherOn')}
        </Button>
      </div>
    </Section>
  );
}

/** Teacher mode toggle. Chosen at module level by `import.meta.env.DEV`, so production builds drop it. */
export const DeveloperSection: () => React.ReactElement | null = import.meta.env.DEV ? DeveloperSectionDev : () => null;
