// True or false: two large options. Option ids come from the quiz (default "true" / "false").
import { useUstaadT } from '../../i18n/useUstaadT';
import { ChoiceList } from './ChoiceList';
import type { QuestionProps } from './shared';
export function TrueFalse({ quiz, value, onChange, disabled, verdict, promptId }: QuestionProps) {
  const { t } = useUstaadT();
  const options = quiz.options?.length ? quiz.options : [{ id: 'true', text: t('quiz.true') }, { id: 'false', text: t('quiz.false') }];
  return <ChoiceList options={options} value={value} onChange={onChange} labelledBy={promptId} disabled={disabled} verdict={verdict} className="ustaad-choices--row" />;
}
