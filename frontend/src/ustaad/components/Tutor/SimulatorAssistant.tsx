import { useRef, useState } from 'react';
import { Bot, Send } from 'lucide-react';
import { useTutorChat } from '../../hooks/useTutorChat';
import { LANG_NAMES } from '../../hooks/tutorTypes';
import { buildTutorContext } from '../../core/tutorContext';
import { readCircuitSnapshot } from '../../services/tutorContextReader';
import { loadPrefs } from '../../services/storage/prefs';
import { ChatThread } from './ChatThread';
import './tutor.css';
import './panel.css';

/** The free simulator assistant has no topic, quiz or progress state. */
export function SimulatorAssistant({ onClose }: { onClose: () => void }) {
  const [draft, setDraft] = useState('');
  const [lang] = useState(() => loadPrefs().lang);
  const signal = useRef(new AbortController());
  const chat = useTutorChat({
    lang, languageName: l => LANG_NAMES[l],
    getSessionSignal: () => signal.current.signal,
    getContext: req => buildTutorContext({
      ...readCircuitSnapshot(), lesson: null, step: null, previousAnswers: [],
      lang, requestKind: req.kind, selection: req.selection,
    }),
  });
  const send = () => {
    const text = draft.trim();
    if (!text || chat.busy) return;
    setDraft('');
    void chat.ask(text);
  };
  return <section className="ustaad-panel u-tutor" style={{ width: 360 }} aria-label="Simulator AI assistant">
    <header className="u-tutor__composerhead" style={{ padding: 16, display: 'flex', gap: 8, alignItems: 'center' }}>
      <Bot size={20} /><strong>Simulator AI assistant</strong>
      <button type="button" className="u-tutor__msgbtn" style={{ marginLeft: 'auto' }} onClick={onClose}>Close</button>
    </header>
    <div className="u-tutor__body" style={{ overflowY: 'auto', flex: 1 }}>
      <p>Ask about your circuit, sketch or compiler errors.</p>
      <ChatThread messages={chat.messages} onRetry={chat.retry} onCancel={chat.cancel} />
    </div>
    <form className="u-tutor__composer" onSubmit={e => { e.preventDefault(); send(); }}>
      <label htmlFor="sim-ai-question">Ask the assistant</label>
      <textarea id="sim-ai-question" className="ustaad-textarea" value={draft} onChange={e => setDraft(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
      <button type="submit" className="u-tutor__send" disabled={chat.busy || !draft.trim()} aria-label="Send"><Send size={18} /></button>
    </form>
  </section>;
}
