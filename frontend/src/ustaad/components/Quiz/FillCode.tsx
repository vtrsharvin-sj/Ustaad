// Fill in the code: the prompt's code with a text input where the blank (___) is, inside the code block. When the
// prompt has no blank the input sits under the code.
import { type ReactNode } from 'react';
import { useUstaadT } from '../../i18n/useUstaadT';
import { CodeBlock, splitPrompt, type QuestionProps } from './shared';
import { QuizPrompt } from './shared';
import { ChoiceList } from './ChoiceList';
const BLANK = /_{3,}/;
export function FillCode({ quiz, value, onChange, onSubmit, disabled, verdict, promptId }: QuestionProps) {
  const { t } = useUstaadT();
  if (quiz.options?.length) return <>
    <QuizPrompt text={quiz.prompt.replace(/_{3,}/g, '?')} id={promptId} />
    <ChoiceList options={quiz.options} value={value} onChange={onChange} labelledBy={promptId} disabled={disabled} verdict={verdict} mono />
  </>;
  let placed = false;
  const input = (key: string): ReactNode => (
    <input
      key={key}
      className="ustaad-fill-input ustaad-mono"
      type="text"
      autoComplete="off"
      autoCapitalize="off"
      spellCheck={false}
      aria-label={t('quiz.fillLabel')}
      aria-describedby={promptId}
      size={Math.max(6, Math.min(24, value.length + 2))}
      value={value}
      disabled={disabled}
      placeholder={t('quiz.fillPlaceholder')}
      data-verdict={verdict ?? undefined}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onSubmit?.(); } }}
    />
  );
  /** One code line with its first blank replaced by the input. */
  const line = (text: string, key: string): ReactNode => {
    const m = BLANK.exec(text);
    if (!m || placed) return text;
    placed = true;
    return [text.slice(0, m.index), input(key), text.slice(m.index + m[0].length)];
  };
  const blocks: ReactNode[] = [];
  splitPrompt(quiz.prompt).forEach((seg, i) => {
    const lines = seg.text.split('\n');
    if (seg.code || lines.some((l) => BLANK.test(l))) {
      // Prose lines stay prose; the fenced block and any line holding a blank are code.
      if (seg.code) {
        blocks.push(<CodeBlock key={i}>{lines.map((l, j) => <span key={j} className="ustaad-quiz-codeline">{line(l, `f${i}-${j}`)}{'\n'}</span>)}</CodeBlock>);
      } else {
        lines.forEach((l, j) => {
          if (BLANK.test(l)) blocks.push(<CodeBlock key={`${i}-${j}`}>{line(l, `f${i}-${j}`)}</CodeBlock>);
          else if (l.trim()) blocks.push(<p key={`${i}-${j}`} className="ustaad-quiz-prompt__text">{l.trim()}</p>);
        });
      }
    } else {
      blocks.push(<p key={i} className="ustaad-quiz-prompt__text">{seg.text.trim()}</p>);
    }
  });
  return (
    <div id={promptId} className="ustaad-quiz-prompt ustaad-quiz-prompt--fill">
      {blocks}
      {!placed && <div className="ustaad-quiz-field">{input('tail')}</div>}
    </div>
  );
}
