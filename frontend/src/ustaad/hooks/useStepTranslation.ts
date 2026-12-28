// Display-only translation of tutor text (task 11.8; requirements 9.4-9.9).
//
// Translation never touches the lesson, the step, the circuit, the code or the progress: it only
// changes which string is rendered. Only the visible text is translated, one request per field,
// and a text already translated in this session (or stored in IndexedDB) costs no request.
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { UstaadLng } from '../i18n/instance';
import { useUstaadT } from '../i18n/useUstaadT';
import {
  contentKey,
  peekTranslation,
  resetTranslationBreaker,
  stepFieldKey,
  translateText,
  type TranslateErrorKind,
  type TranslateLang,
} from '../services/translationService';
import { bundledStep } from '../lessons/bundledSteps';

export type TranslationStatus = 'idle' | 'loading' | 'done' | 'fallback';

const LNG_TO_LANG: Record<UstaadLng, TranslateLang> = { en: 'en-IN', hi: 'hi-IN', ta: 'ta-IN' };
/** The active Ustaad language as a backend language code. */
export function useTranslateLang(): TranslateLang {
  const { lng } = useUstaadT();
  return LNG_TO_LANG[(lng as UstaadLng) in LNG_TO_LANG ? (lng as UstaadLng) : 'en'];
}

interface Field {
  /** Cache key; content-addressed when omitted. */
  key?: string;
  text: string;
}
interface Settled {
  dep: string;
  texts: string[];
  status: TranslationStatus;
  error?: TranslateErrorKind;
}

/** Shared engine: translates several fields of one visible unit together. */
function useTranslatedFields(scope: string, fields: Field[], lang: TranslateLang) {
  const [nonce, setNonce] = useState(0);
  const [settled, setSettled] = useState<Settled | null>(null);
  const keys = fields.map((f) => f.key ?? contentKey(f.text, lang));
  const dep = `${scope}|${lang}|${nonce}|${keys.join('|')}`;
  const english = fields.map((f) => f.text);

  // A translation already known in this session shows immediately, without a loading flash.
  const peeked = useMemo(() => {
    if (lang === 'en-IN') return null;
    const hits = keys.map((k) => peekTranslation(k));
    return hits.every((h) => h !== undefined) ? (hits as string[]) : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dep]);

  useEffect(() => {
    if (lang === 'en-IN' || peeked || english.every((t) => !t.trim())) return;
    const ctl = new AbortController();
    void Promise.all(fields.map((f, i) => translateText(f.text, lang, { key: keys[i], signal: ctl.signal }))).then((rs) => {
      if (ctl.signal.aborted) return;
      const bad = rs.find((r) => r.source === 'fallback' || r.partial);
      setSettled({ dep, texts: rs.map((r) => r.text), status: bad ? 'fallback' : 'done', error: bad?.error });
    });
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dep]);

  const retry = useCallback(() => {
    resetTranslationBreaker();
    setSettled(null);
    setNonce((n) => n + 1);
  }, []);

  if (lang === 'en-IN') return { texts: english, status: 'idle' as TranslationStatus, error: undefined, retry };
  if (peeked) return { texts: peeked, status: 'done' as TranslationStatus, error: undefined, retry };
  if (settled && settled.dep === dep) return { texts: settled.texts, status: settled.status, error: settled.error, retry };
  return { texts: english, status: 'loading' as TranslationStatus, error: undefined, retry };
}

export interface StepTranslationInput {
  lessonId: string;
  contentVersion: number;
  step: number;
  heading: string;
  content: string;
}
export interface StepTranslation {
  heading: string;
  content: string;
  status: TranslationStatus;
  error?: TranslateErrorKind;
  retry: () => void;
}

/** Heading and body of the visible step in the active language (English while loading or on failure). */
export function useStepTranslation(input: StepTranslationInput | null): StepTranslation {
  const lang = useTranslateLang();
  const i = input ?? { lessonId: '', contentVersion: 0, step: 0, heading: '', content: '' };
  // Bundled hand-written text (Module 1): shown at once, no request, nothing to retry.
  const own = bundledStep(i.lessonId, i.step, i.contentVersion, lang);
  const r = useTranslatedFields(
    `${i.lessonId}#${i.step}`,
    [
      { key: stepFieldKey(i.lessonId, i.step, 'heading', lang, i.contentVersion), text: i.heading },
      { key: stepFieldKey(i.lessonId, i.step, 'content', lang, i.contentVersion), text: i.content },
    ],
    own ? 'en-IN' : lang,
  );
  if (own) return { heading: own.heading, content: own.content, status: 'done', error: undefined, retry: r.retry };
  return { heading: r.texts[0], content: r.texts[1], status: r.status, error: r.error, retry: r.retry };
}

export interface TranslatedText {
  text: string;
  status: TranslationStatus;
  error?: TranslateErrorKind;
  retry: () => void;
}

/**
 * One piece of English text (quiz question, feedback, hint, solution, celebration explanation) in
 * the active language. Pass `enabled: false` to skip translating (for example, a hint not yet shown).
 */
export function useTranslatedText(
  text: string,
  opts: { key?: string; enabled?: boolean; /** Hand-written translation in the active language: used as is, no request is made. */ bundled?: string } = {},
): TranslatedText {
  const lang = useTranslateLang();
  // With a bundled translation the hook below still runs (disabled), so the hook order never changes.
  const enabled = (opts.enabled ?? true) && opts.bundled === undefined;
  const r = useTranslatedFields(opts.key ?? 'txt', [{ key: opts.key, text: enabled ? text : '' }], enabled ? lang : 'en-IN');
  if (opts.bundled !== undefined) return { text: opts.bundled, status: 'done', error: undefined, retry: r.retry };
  return { text: enabled ? r.texts[0] : text, status: enabled ? r.status : 'idle', error: r.error, retry: r.retry };
}

