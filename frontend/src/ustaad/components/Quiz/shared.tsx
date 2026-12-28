// Shared pieces of the quiz components: the common props and the prompt renderer (prose plus ``` code blocks).
import type { ReactNode } from 'react';
import type { Quiz } from '../../core/types';
export type Verdict = 'correct' | 'incorrect' | null;
/** Props every single-question component takes. The answer is a string: an option id or typed text. */
export interface QuestionProps {
  quiz: Quiz;
  value: string;
  onChange: (v: string) => void;
  /** Enter inside a text field submits. */
  onSubmit?: () => void;
  disabled?: boolean;
  verdict?: Verdict;
  /** Id of the element holding the prompt, for aria-labelledby. */
  promptId: string;
  /** Changes when a voice transcript was put in the box; the box takes focus. */
  focusToken?: number;
}
export interface PromptSegment { code: boolean; text: string }
/** Split a prompt into prose and fenced code blocks. */
export function splitPrompt(text: string): PromptSegment[] {
  const out: PromptSegment[] = [];
  const re = /```[^\n]*\n?([\s\S]*?)```/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push({ code: false, text: text.slice(last, m.index) });
    out.push({ code: true, text: m[1].replace(/\n$/, '') });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ code: false, text: text.slice(last) });
  return out.filter((s) => s.text.trim() !== '' || s.code);
}
export function CodeBlock({ children }: { children: ReactNode }) {
  return <pre className="ustaad-quiz-code ustaad-mono" tabIndex={0}><code>{children}</code></pre>;
}
export function QuizPrompt({ text, id }: { text: string; id: string }) {
  return (
    <div id={id} className="ustaad-quiz-prompt">
      {splitPrompt(text).map((s, i) =>
        s.code ? <CodeBlock key={i}>{s.text}</CodeBlock> : <p key={i} className="ustaad-quiz-prompt__text">{s.text.trim()}</p>,
      )}
    </div>
  );
}
