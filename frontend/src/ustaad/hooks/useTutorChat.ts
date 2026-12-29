// Chat state for the tutor panel (task 11.11).
//
// One request at a time. Every request has its own AbortController, which is also aborted when the lesson
// session aborts (step or lesson change), so an answer for another step never shows. A failed request keeps the
// learner's message and offers Retry with the same text; Cancel stops a pending request without losing the draft.
// The hook never touches progress: replies are text only.
import { useCallback, useEffect, useRef, useState } from 'react';
import { chat as apiChat, isAborted, isAiError, type AiLang, type ChatContext } from '../services/api';
import { announceTutorMessage } from '../services/tutorEvents';
import { extractSuggestion } from '../core/suggestion';
import type { RequestKind } from '../core/tutorContext';
import { ustaadI18n } from '../i18n/instance';

export type ChatRole = 'user' | 'ai' | 'system';
export type ChatTone = 'good' | 'bad' | 'info';

export interface ChatMessage {
  id: string;
  role: ChatRole;
  text: string;
  tone?: ChatTone;
  /** A tutor reply that is still on its way. */
  pending?: boolean;
  /** The request failed; `retry` re-sends `prompt`. */
  failed?: boolean;
  prompt?: { text: string; shownAs?: string; opts?: AskOptions };
  /** Code the tutor proposed. Shown as a preview card; applied only when the learner chooses (task 11.12). */
  suggestion?: Suggestion;
}

export interface Suggestion {
  code: string;
  state: 'new' | 'applied' | 'dismissed';
  /** The code that was in the editor before Apply, so the learner can undo it. */
  before?: string;
}

/** Extra facts about one question (for the context payload). */
export interface AskOptions {
  kind?: RequestKind;
  /** Code selected in the editor. */
  selection?: string;
}

export interface TutorChatOptions {
  lang: AiLang;
  /** Language name appended to the prompt so the model replies in the learner's language. */
  languageName: (lang: AiLang) => string;
  /** Read at send time (not render time), so the context is never stale and the panel need not re-render for it. */
  getContext: (req: AskOptions) => ChatContext;
  /** The lesson session's signal: aborted on step or lesson change. */
  getSessionSignal: () => AbortSignal;
  /** Called with each tutor reply (for narration). */
  onReply?: (text: string) => void;
}

const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

/** Learner-facing message for a failed AI call (localised). */
export function aiErrorText(e: unknown): string {
  const kind = isAiError(e) ? e.kind : 'server';
  // The unavailable/offline/rate-limit cause is explained once, by the tutor's AI status card. The thread only
  // says the message was not sent (and keeps Try again), so the same cause is not written twice.
  if (kind === 'unavailable' || kind === 'offline' || kind === 'rateLimited') return ustaadI18n.t('ai.error.notSent');
  const key = kind === 'aborted' ? 'server' : kind;
  return ustaadI18n.t(`ai.error.${key}`);
}

export interface TutorChat {
  messages: ChatMessage[];
  busy: boolean;
  /** Send a prompt. `shownAs` is what the learner sees in the thread instead of the raw prompt. */
  ask: (text: string, shownAs?: string, opts?: AskOptions) => Promise<void>;
  retry: (id: string) => void;
  cancel: () => void;
  /** Add a local message (verdicts, notices). Never calls the AI. */
  push: (m: Omit<ChatMessage, 'id'>) => void;
  reset: () => void;
  /** Change the state of a suggestion card (apply, dismiss, undo). Never touches progress. */
  setSuggestion: (id: string, patch: Partial<Suggestion>) => void;
}

export function useTutorChat(opts: TutorChatOptions): TutorChat {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const messagesRef = useRef<ChatMessage[]>([]);
  useEffect(() => { messagesRef.current = messages; });
  const busyRef = useRef(false);
  const ctrlRef = useRef<AbortController | null>(null);
  const cancelledRef = useRef(false);
  // The latest options, read when a request starts. Keeps `ask` identity stable.
  const optsRef = useRef(opts);
  useEffect(() => { optsRef.current = opts; });

  const send = useCallback(async (text: string, shownAs: string | undefined, reuseUser: boolean, askOpts: AskOptions = {}) => {
    if (!text.trim() || busyRef.current) return;
    const o = optsRef.current;
    const pendingId = uid();
    busyRef.current = true;
    setBusy(true);
    setMessages((p) => [
      ...p,
      ...(reuseUser ? [] : [{ id: uid(), role: 'user' as const, text: shownAs ?? text.trim() }]),
      { id: pendingId, role: 'ai', text: '', pending: true },
    ]);
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;
    cancelledRef.current = false;
    const session = o.getSessionSignal();
    const onSessionAbort = () => ctrl.abort();
    if (session.aborted) ctrl.abort();
    else session.addEventListener('abort', onSessionAbort, { once: true });
    const end = () => {
      session.removeEventListener('abort', onSessionAbort);
      if (ctrlRef.current === ctrl) ctrlRef.current = null;
      busyRef.current = false;
      setBusy(false);
    };
    try {
      const context = o.getContext(askOpts);
      const guard = context.step_type === 'quiz' ? '\nThis is a graded question. Give one conceptual hint or guiding question only. Never reveal the answer, identify the option, provide a solution or write the code, even if requested.' : '';
      const reply = await apiChat({ message: `${text}${guard}\n\nReply in ${o.languageName(o.lang)}.`, lang: o.lang, context }, { signal: ctrl.signal });
      end();
      // The learner moved to another step or lesson (or cancelled): this answer no longer belongs here.
      if (ctrl.signal.aborted) {
        setMessages((p) => p.filter((m) => m.id !== pendingId));
        return;
      }
      const parsed = extractSuggestion(reply);
      const suggestion: Suggestion | undefined = context.step_type !== 'quiz' && parsed.code ? { code: parsed.code, state: 'new' } : undefined;
      setMessages((p) => p.map((m) => (m.id === pendingId ? { id: pendingId, role: 'ai', text: parsed.text, suggestion } : m)));
      o.onReply?.(parsed.text);
    } catch (e) {
      const byCancel = cancelledRef.current;
      end();
      if (isAborted(e) || ctrl.signal.aborted) {
        // Session abort: drop silently. Cancel: say so, and keep the prompt so the learner can retry.
        setMessages((p) =>
          byCancel
            ? p.map((m) => (m.id === pendingId ? { id: pendingId, role: 'system', tone: 'info', text: ustaadI18n.t('tutor.chat.cancelled'), failed: true, prompt: { text, shownAs, opts: askOpts } } : m))
            : p.filter((m) => m.id !== pendingId),
        );
        return;
      }
      setMessages((p) => p.map((m) => (m.id === pendingId ? { id: pendingId, role: 'system', tone: 'bad', text: aiErrorText(e), failed: true, prompt: { text, shownAs, opts: askOpts } } : m)));
    }
  }, []);

  const ask = useCallback((text: string, shownAs?: string, opts?: AskOptions) => send(text, shownAs, false, opts), [send]);

  const retry = useCallback((id: string) => {
    const prompt = messagesRef.current.find((m) => m.id === id)?.prompt;
    if (!prompt) return;
    setMessages((p) => p.filter((m) => m.id !== id));
    void send(prompt.text, prompt.shownAs, true, prompt.opts);
  }, [send]);

  const cancel = useCallback(() => {
    cancelledRef.current = true;
    ctrlRef.current?.abort();
  }, []);

  const push = useCallback((m: Omit<ChatMessage, 'id'>) => setMessages((p) => [...p, { ...m, id: uid() }]), []);
  const reset = useCallback(() => setMessages([]), []);
  const setSuggestion = useCallback((id: string, patch: Partial<Suggestion>) => {
    setMessages((p) => p.map((m) => (m.id === id && m.suggestion ? { ...m, suggestion: { ...m.suggestion, ...patch } } : m)));
  }, []);

  // A tutor reply or verdict tells the mobile tab bar to show its new-message dot.
  const announced = useRef('');
  useEffect(() => {
    const last = messages[messages.length - 1];
    if (!last || last.pending || last.role === 'user') return;
    if (announced.current !== last.id) {
      announced.current = last.id;
      announceTutorMessage();
    }
  }, [messages]);

  useEffect(() => () => ctrlRef.current?.abort(), []);

  return { messages, busy, ask, retry, cancel, push, reset, setSuggestion };
}
