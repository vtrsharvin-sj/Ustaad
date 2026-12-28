// Identify the component: options with the Ustaad illustration for the part when the option id names one.
import { ILLUSTRATIONS } from '../../design/illustrations';
import type { IllustrationId } from '../../core/types';
import { ChoiceList } from './ChoiceList';
import type { QuestionProps } from './shared';
export function IdentifyComponent({ quiz, value, onChange, disabled, verdict, promptId }: QuestionProps) {
  const options = (quiz.options ?? []).map((o) => {
    const Art = ILLUSTRATIONS[o.id as IllustrationId];
    return { ...o, lead: Art ? <Art size={48} /> : undefined };
  });
  return <ChoiceList options={options} value={value} onChange={onChange} labelledBy={promptId} disabled={disabled} verdict={verdict} className="ustaad-choices--grid" />;
}
