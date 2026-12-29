import { useEffect, useRef, useState } from 'react';
import { Loader2, Send, Sparkles } from 'lucide-react';
import { Button } from '../../design/components/Button';
import { buildTutorContext } from '../../core/tutorContext';
import { useUstaadT } from '../../i18n/useUstaadT';
import { chat, isAborted, isAiError } from '../../services/api';
import { loadPrefs } from '../../services/storage/prefs';
import { readCircuitSnapshot } from '../../services/tutorContextReader';
import './ProjectAskPanel.css';

interface Turn {
  id: number;
  question: string;
  reply?: string;
  error?: string;
}

/**
 * "Ask Ustaad" for personal projects: free chat with the AI tutor, with the project's board, parts, wires
 * and code as context. There are no lesson steps here. It reads the stores only when a question is sent.
 */
export function ProjectAskPanel({ projectName }: { projectName: string }) {
  const { t } = useUstaadT();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const counter = useRef(0);

  const input = useRef<HTMLTextAreaElement>(null);
  const thread = useRef<HTMLDivElement>(null);
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    if (thread.current) thread.current.scrollTop = thread.current.scrollHeight;
  }, [turns.length]);

  const ask = async (id: number, question: string) => {
    const lang = loadPrefs().lang;
    const snap = readCircuitSnapshot();
    const context = buildTutorContext({
      lesson: null,
      step: null,
      ...snap,
      previousAnswers: [],
      lang,
      requestKind: 'question',
    });
    context.lesson_title = `Personal project: ${projectName}`;
    abort.current?.abort();
    const ctl = new AbortController();
    abort.current = ctl;
    setBusy(true);
    setTurns((ts) => ts.map((turn) => turn.id === id && turn.error ? { ...turn, error: undefined } : turn));
    try {
      const reply = await chat({ message: question, lang, context }, { signal: ctl.signal });
      setTurns((ts) => ts.map((x) => (x.id === id ? { ...x, reply, error: undefined } : x)));
    } catch (e) {
      if (isAborted(e)) return;
      const key = isAiError(e) && (e.kind === 'offline' || e.kind === 'unavailable') ? 'projectAsk.unavailable' : 'projectAsk.failed';
      setTurns((ts) => ts.map((x) => (x.id === id ? { ...x, error: t(key) } : x)));
    } finally {
      if (abort.current === ctl) setBusy(false);
    }
  };

  const send = () => {
    const q = text.trim();
    if (!q || busy) return;
    const id = ++counter.current;
    setTurns((ts) => [...ts, { id, question: q }]);
    setText('');
    void ask(id, q);
  };

  return (
    <section className="u-ask" aria-label={t('projectAsk.title')} data-testid="project-ask">
      <header className="u-ask__head">
        <Sparkles size={16} aria-hidden="true" />
        <h2 className="u-ask__title">{t('projectAsk.title')}</h2>
      </header>
      <div ref={thread} className="u-ask__thread" role="log" aria-live="polite">
        {turns.length === 0 && <p className="u-ask__hint">{t('projectAsk.hint')}</p>}
        {!turns.length && !text && ['check', 'explain', 'test'].map((key) => {
          const prompt = t(`projectAsk.prompt_${key}`);
          return (
            <button key={key} type="button" className="u-ask__prompt"
              onClick={() => { setText(prompt); input.current?.focus(); }}>
              {prompt}
            </button>
          );
        })}
        {turns.map((x) => (
          <div key={x.id} className="u-ask__turn">
            <p className="u-ask__q">{x.question}</p>
            {x.reply && <p className="u-ask__a">{x.reply}</p>}
            {!x.reply && !x.error && <Loader2 size={16} className="uc-spin" aria-label={t('projectAsk.thinking')} />}
            {x.error && (
              <p className="u-ask__err" role="alert">
                {x.error}{' '}
                <button type="button" className="u-ask__retry" onClick={() => void ask(x.id, x.question)} disabled={busy}>
                  {t('common.retry')}
                </button>
              </p>
            )}
          </div>
        ))}
      </div>
      <form
        className="u-ask__form"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <label className="u-ask__label" htmlFor="u-ask-input">
          {t('projectAsk.label')}
        </label>
        <textarea
          ref={input}
          id="u-ask-input"
          className="u-ask__input"
          rows={2}
          value={text}
          maxLength={1500}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
        />
        <Button type="submit" variant="primary" disabled={!text.trim() || busy} leadingIcon={<Send size={16} />}>
          {t('projectAsk.send')}
        </Button>
      </form>
    </section>
  );
}
