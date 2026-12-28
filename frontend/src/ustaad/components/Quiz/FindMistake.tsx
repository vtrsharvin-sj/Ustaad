// Find the mistake: a selectable list of connections or code lines, shown in the code font.
import { ChoiceList } from './ChoiceList';
import type { QuestionProps } from './shared';
export function FindMistake({ quiz, value, onChange, disabled, verdict, promptId }: QuestionProps) {
  return <ChoiceList options={quiz.options ?? []} value={value} onChange={onChange} labelledBy={promptId} disabled={disabled} verdict={verdict} mono />;
}
