// Renders a lesson step's text as short blocks: paragraphs, lists, answer choices, a highlighted question and
// code in a monospace block. Code and calls like setup() are never translated or reflowed.
import { memo, useMemo, type ReactNode } from 'react';
import { parseStepText, splitInlineCode } from '../../core/stepText';

function Inline({ text }: { text: string }): ReactNode {
  const parts = splitInlineCode(text);
  if (parts.length === 1 && !parts[0].code) return <>{text}</>;
  return (
    <>
      {parts.map((p, i) => (p.code ? <code key={i} className="u-tutor__code-inline">{p.text}</code> : <span key={i}>{p.text}</span>))}
    </>
  );
}

export const StructuredText = memo(function StructuredText({ text }: { text: string }) {
  const blocks = useMemo(() => parseStepText(text), [text]);
  return (
    <div className="ustaad-step-content u-tutor__text">
      {blocks.map((b, i) => {
        switch (b.kind) {
          case 'code':
            return (
              <pre key={i} className="u-tutor__code" tabIndex={0} lang="en" translate="no">
                <code>{b.text}</code>
              </pre>
            );
          case 'list': {
            const Tag = b.ordered ? 'ol' : 'ul';
            return (
              <Tag key={i} className={`u-tutor__list${b.ordered ? ' u-tutor__list--ordered' : ''}`}>
                {b.items.map((it, j) => <li key={j}><Inline text={it} /></li>)}
              </Tag>
            );
          }
          case 'choices':
            return (
              <ul key={i} className="u-tutor__choices">
                {b.items.map((it, j) => <li key={j}>{it}</li>)}
              </ul>
            );
          case 'question':
            return <p key={i} className="u-tutor__question"><Inline text={b.text} /></p>;
          default:
            return <p key={i}><Inline text={b.text} /></p>;
        }
      })}
    </div>
  );
});
