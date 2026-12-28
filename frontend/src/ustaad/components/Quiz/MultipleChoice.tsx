// Multiple choice: a radiogroup of the quiz options.
import { ChoiceList } from './ChoiceList';
import type { QuestionProps } from './shared';
export function MultipleChoice({ quiz, value, onChange, disabled, verdict, promptId }: QuestionProps) {
  return <ChoiceList options={quiz.options ?? []} value={value} onChange={onChange} labelledBy={promptId} disabled={disabled} verdict={verdict} />;
}
