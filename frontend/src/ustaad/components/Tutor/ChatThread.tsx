// The conversation: the learner's messages, Ustaad's replies and short system notes (quiz verdicts, errors).
// It is a polite live region, so a screen reader announces each new reply. A reply that is still coming shows a
// Cancel button; a failed request keeps the learner's message and offers Try again.
import { memo, useState } from 'react';
import { Check, Copy, Loader2, RotateCcw, X } from 'lucide-react';
import type { ChatMessage, Suggestion } from '../../hooks/useTutorChat';
import { SuggestionCard } from './SuggestionCard';
import { StructuredText } from './StructuredText';
import { useUstaadT } from '../../i18n/useUstaadT';

export interface ChatThreadProps {
  messages: ChatMessage[];
  onRetry: (id: string) => void;
  onCancel: () => void;
  /** The topic's starter code (for the Apply confirmation) and the handler for suggestion card changes. */
  starterCode?: string;
  onSuggestion?: (id: string, patch: Partial<Suggestion>) => void;
}

interface RowProps extends Pick<ChatThreadProps, 'onRetry' | 'onCancel' | 'starterCode' | 'onSuggestion'> {
  m: ChatMessage;
}

function Row({ m, onRetry, onCancel, starterCode, onSuggestion }: RowProps) {
  const { t } = useUstaadT();
  const [copied, setCopied] = useState(false);
  const copy = () => {
    void navigator.clipboard?.writeText(m.text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }).catch(() => undefined);
  };
  if (m.pending) {
    return (
      <li className="ustaad-msg ustaad-msg-ai u-tutor__msg u-tutor__msg--pending" data-role="ai" data-pending="true">
        <span className="u-tutor__thinking"><Loader2 size={16} className="u-tutor__spin" aria-hidden="true" /> {t('tutor.chat.thinking')}</span>
        <button type="button" className="u-tutor__msgbtn" data-testid="chat-cancel" onClick={onCancel}>
          <X size={14} aria-hidden="true" /> {t('tutor.chat.cancel')}
        </button>
      </li>
    );
  }
  if (m.role === 'user') {
    return (
      <li className="ustaad-msg ustaad-msg-user u-tutor__msg" data-role="user">
        <span className="u-tutor__who">{t('tutor.chat.you')}</span>
        <p className="u-tutor__plain">{m.text}</p>
      </li>
    );
  }
  if (m.role === 'system') {
    return (
      <li className={`u-tutor__msg u-tutor__note u-tutor__note--${m.tone ?? 'info'}`} data-role="system" role={m.failed ? 'alert' : undefined}>
        <span>{m.text}</span>
        {m.failed && m.prompt && (
          <button type="button" className="u-tutor__msgbtn" data-testid="chat-retry" onClick={() => onRetry(m.id)}>
            <RotateCcw size={14} aria-hidden="true" /> {t('tutor.chat.retry')}
          </button>
        )}
      </li>
    );
  }
  return (
    <li className="ustaad-msg ustaad-msg-ai u-tutor__msg" data-role="ai">
      <span className="u-tutor__who">{t('tutor.chat.tutor')}</span>
      {m.text && <StructuredText text={m.text} />}
      {m.suggestion && onSuggestion && (
        <SuggestionCard suggestion={m.suggestion} starterCode={starterCode} onChange={(patch) => onSuggestion(m.id, patch)} />
      )}
      <div className="u-tutor__msgactions">
        <button type="button" className="u-tutor__msgbtn" onClick={copy}>
          {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />} {copied ? t('tutor.chat.copied') : t('tutor.chat.copy')}
        </button>
      </div>
    </li>
  );
}

export const ChatThread = memo(function ChatThread({ messages, onRetry, onCancel, starterCode, onSuggestion }: ChatThreadProps) {
  const { t } = useUstaadT();
  return (
    <ol className={`ustaad-messages u-tutor__thread${messages.length === 0 ? ' u-tutor__thread--empty' : ''}`} role="log" aria-live="polite" aria-relevant="additions text" aria-label={t('tutor.chat.region')} data-testid="chat-thread">
      {messages.map((m) => <Row key={m.id} m={m} onRetry={onRetry} onCancel={onCancel} starterCode={starterCode} onSuggestion={onSuggestion} />)}
    </ol>
  );
});
