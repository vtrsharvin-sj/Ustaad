import { Badge } from '../design/components';
import { useUstaadT } from '../i18n/useUstaadT';

/** Small "English" badge shown next to a topic title/tagline that is not translated yet. */
export function EnglishMarker({ className }: { className?: string }) {
  const { t } = useUstaadT();
  return (
    <Badge tone="neutral" className={className} data-testid="english-marker">
      {t('lesson.englishMarker')}
    </Badge>
  );
}
