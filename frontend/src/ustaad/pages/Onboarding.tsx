import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, Check, Code2, HardDrive, Headphones, Sprout, Wrench, Zap } from 'lucide-react';
import { Avatar } from '../design/Avatar';
import { Logo } from '../design/brand/Logo';
import { Button } from '../design/components';
import { LedIllustration } from '../design/illustrations/Led';
import { UstaadProviders } from '../components/UstaadProviders';
import { useAccountProfile } from '../components/AuthRoot';
import { useUstaadT } from '../i18n/useUstaadT';
import { setUstaadLanguage } from '../i18n/instance';
import { usePrefs } from '../hooks/usePrefs';
import { useProgressSnapshot } from '../hooks/useProgress';
import { progressStore } from '../services/progressStore';
import { loadPrefs, updatePrefs, type PrefLang } from '../services/storage/prefs';
import {
  SKIP_ANSWERS,
  autoNarrationFor,
  cleanName,
  difficultyFor,
  type Experience,
  type OnboardingAnswers,
  type Preference,
} from './onboardingModel';
import './Onboarding.css';

const TOTAL = 4;
const ACCOUNT_RETURN_KEY = 'ustaad-onboarding-account-return';

function accountReturnPending(): boolean {
  try { return sessionStorage.getItem(ACCOUNT_RETURN_KEY) === '1'; } catch { return false; }
}
function setAccountReturn(pending: boolean): void {
  try {
    if (pending) sessionStorage.setItem(ACCOUNT_RETURN_KEY, '1');
    else sessionStorage.removeItem(ACCOUNT_RETURN_KEY);
  } catch { /* Setup still works when session storage is unavailable. */ }
}

/** Language names are shown in their own script on purpose: a learner must find theirs at a glance. */
const LANGUAGE_CARDS: { lang: PrefLang; lng: 'en' | 'hi' | 'ta'; native: string; invite: string }[] = [
  { lang: 'en-IN', lng: 'en', native: 'English', invite: 'Learn in English' },
  { lang: 'hi-IN', lng: 'hi', native: 'हिंदी', invite: 'हिंदी में सीखें' },
  { lang: 'ta-IN', lng: 'ta', native: 'தமிழ்', invite: 'தமிழில் கற்கலாம்' },
];

const EXPERIENCE_OPTIONS: { value: Experience; key: string; icon: ReactNode }[] = [
  { value: 'beginner', key: 'beginner', icon: <Sprout size={22} /> },
  { value: 'some', key: 'some', icon: <Zap size={22} /> },
  { value: 'programmer', key: 'programmer', icon: <Code2 size={22} /> },
];

const PREFERENCE_OPTIONS: { value: Preference; key: string; icon: ReactNode }[] = [
  { value: 'text', key: 'text', icon: <BookOpen size={22} /> },
  { value: 'voice', key: 'voice', icon: <Headphones size={22} /> },
  { value: 'hands-on', key: 'hands', icon: <Wrench size={22} /> },
];

/** Where the learner's answers go: profile and onboardedAt in progress, narration and difficulty in prefs. */
async function saveAnswers(a: OnboardingAnswers): Promise<void> {
  const displayName = cleanName(a.displayName);
  await progressStore.setOnboarded({
    experience: a.experience,
    preference: a.preference,
    ...(displayName ? { displayName } : {}),
  });
  const prefs = loadPrefs();
  updatePrefs({
    narration: { ...prefs.narration, auto: autoNarrationFor(a.preference) },
    wiringDifficulty: difficultyFor(a.experience),
  });
  await progressStore.flush();
}

/** Replay: profile and preferences only. onboardedAt, events, unlocks and lastLesson stay as they are. */
async function saveReplayAnswers(a: OnboardingAnswers): Promise<void> {
  await progressStore.updateProfile({
    experience: a.experience,
    preference: a.preference,
    displayName: cleanName(a.displayName),
  });
  const prefs = loadPrefs();
  updatePrefs({
    narration: { ...prefs.narration, auto: autoNarrationFor(a.preference) },
    wiringDifficulty: difficultyFor(a.experience),
  });
  await progressStore.flush();
}

/** Four-node circuit trace. Filled up to the current step; the last node is an LED that lights at the end. */
function TraceProgress({ step, label, valueText }: { step: number; label: string; valueText: string }) {
  return (
    <div className="u-onb-trace" role="progressbar" aria-label={label} aria-valuemin={1} aria-valuemax={TOTAL} aria-valuenow={step} aria-valuetext={valueText}>
      {Array.from({ length: TOTAL }, (_, i) => {
        const n = i + 1;
        const state = n < step ? 'done' : n === step ? 'current' : 'todo';
        return (
          <span key={n} className="u-onb-trace__seg" aria-hidden="true">
            {i > 0 && <span className={`u-onb-trace__wire${n <= step ? ' is-on' : ''}`} />}
            <span className={`u-onb-trace__node u-onb-trace__node--${state}${n === TOTAL ? ' is-led' : ''}`}>
              {state === 'done' && <Check size={10} strokeWidth={3.5} />}
            </span>
          </span>
        );
      })}
    </div>
  );
}

/** Quiet circuit-board lines in the lower corner. Decorative only. */
function BoardTraces() {
  return (
    <svg className="u-onb__traces" viewBox="0 0 520 260" fill="none" aria-hidden="true" focusable="false">
      <g stroke="var(--u-border)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M0 220 H150 L190 180 H320" />
        <path d="M0 170 H90 L120 140 H250 L280 110 H400" />
        <path d="M0 250 H260 L300 210 H460" />
        <path d="M120 140 V90 H210" />
      </g>
      <g fill="var(--u-surface)" stroke="var(--u-border)" strokeWidth="2">
        <circle cx="320" cy="180" r="5" />
        <circle cx="400" cy="110" r="5" />
        <circle cx="460" cy="210" r="5" />
        <circle cx="210" cy="90" r="5" />
      </g>
      <circle className="u-onb__led" cx="400" cy="110" r="5" fill="var(--u-accent)" stroke="none" />
    </svg>
  );
}

interface OptionCardProps {
  name: string;
  value: string;
  checked: boolean;
  onSelect: () => void;
  icon?: ReactNode;
  title: ReactNode;
  hint?: ReactNode;
  lang?: string;
  large?: boolean;
}

/** A native radio dressed as a card: arrow keys, Space and grouping come from the browser. */
function OptionCard({ name, value, checked, onSelect, icon, title, hint, lang, large }: OptionCardProps) {
  return (
    <label className={`u-onb-opt${large ? ' u-onb-opt--lang' : ''}${checked ? ' is-checked' : ''}`}>
      <input className="u-onb-opt__input" type="radio" name={name} value={value} checked={checked} onChange={onSelect} />
      {icon && <span className="u-onb-opt__icon" aria-hidden="true">{icon}</span>}
      <span className="u-onb-opt__text">
        <span className="u-onb-opt__title" lang={lang}>{title}</span>
        {hint && <span className="u-onb-opt__hint" lang={lang}>{hint}</span>}
      </span>
      <span className="u-onb-opt__check" aria-hidden="true">
        <Check size={14} strokeWidth={3} />
      </span>
    </label>
  );
}

function OnboardingFlow() {
  const { t } = useUstaadT();
  const account = useAccountProfile();
  const [accountStep, setAccountStep] = useState(false);
  useDocumentTitle(t('title.welcome'));
  const navigate = useNavigate();
  const [prefs] = usePrefs();
  const [params] = useSearchParams();
  const replay = params.get('replay') === '1';
  const { doc, loading } = useProgressSnapshot();
  const originalLang = useRef<PrefLang>(prefs.lang);
  const prefilled = useRef(false);
  const [step, setStep] = useState(() => account.signedIn && accountReturnPending() ? 2 : 1);
  const [lang, setLang] = useState<PrefLang>(prefs.lang);
  const [experience, setExperience] = useState<Experience>('beginner');
  const [preference, setPreference] = useState<Preference>('text');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  const uid = useId();
  const headingId = `${uid}-h`;
  const nameId = `${uid}-name`;
  const nameHintId = `${uid}-name-hint`;

  useEffect(() => { setAccountReturn(false); }, []);

  // Replay: pre-fill the saved answers once progress has loaded.
  useEffect(() => {
    if (!replay || loading || prefilled.current) return;
    prefilled.current = true;
    setExperience(doc.profile.experience ?? 'beginner');
    setPreference(doc.profile.preference ?? 'text');
    setName(doc.profile.displayName ?? '');
  }, [replay, loading, doc.profile]);

  // Move focus to the new step's heading so keyboard and screen-reader users start there.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    heading.current?.focus({ preventScroll: true });
    window.scrollTo?.({ top: 0 });
  }, [step, accountStep]);

  const pickLanguage = (l: PrefLang) => {
    setLang(l);
    void setUstaadLanguage(l);
  };

  const finish = async (answers: OnboardingAnswers, to: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await (replay ? saveReplayAnswers(answers) : saveAnswers(answers));
    } finally {
      navigate(to, { replace: true });
    }
  };

  const skip = async () => {
    if (replay) {
      // Leave everything as it was, including a language previewed on step 1.
      if (busy) return;
      setBusy(true);
      await setUstaadLanguage(originalLang.current);
      navigate('/', { replace: true });
      return;
    }
    await setUstaadLanguage(SKIP_ANSWERS.lang);
    await finish(SKIP_ANSWERS, '/');
  };

  const answers = { lang, experience, preference, displayName: account.signedIn ? account.name ?? name : name };
  const start = () => finish(answers, replay ? '/' : '/learn/l1');
  const startTopicOne = () => finish(answers, '/learn/l1');

  const titleKey = ['onboarding.language.title', 'onboarding.experience.title', 'onboarding.preference.title', 'onboarding.start.title'][step - 1];
  const stepText = t('onboarding.stepOf', { current: step, total: TOTAL });

  const continueToExperience = () => {
    setAccountReturn(false);
    setAccountStep(false);
    setStep(2);
  };

  if (accountStep) return (
    <div className="u-root u-onb">
      <BoardTraces />
      <header className="u-onb__top"><Logo size={30} /></header>
      <main className="u-onb__main" id="u-onb-main">
        <section className="u-onb__step u-rise-in" aria-labelledby={headingId}>
          <div className="u-onb__welcome"><Avatar size={112} state="happy" /></div>
          <h1 id={headingId} ref={heading} tabIndex={-1} className="u-onb__title">{t('accountSetup.title')}</h1>
          <p className="u-onb__lead">{t('accountSetup.description')}</p>
          <div className="u-onb-account__actions">
            <Button variant="primary" size="lg" onClick={() => { setAccountReturn(true); account.signIn?.(); }}>{t('accountSetup.signIn')}</Button>
            <Button size="lg" onClick={() => { setAccountReturn(true); account.signUp?.(); }}>{t('accountSetup.signUp')}</Button>
            <Button variant="ghost" size="lg" onClick={continueToExperience}>{t('accountSetup.guest')}</Button>
          </div>
        </section>
        <div className="u-onb__nav">
          <Button variant="ghost" size="lg" leadingIcon={<ArrowLeft size={18} />} onClick={() => { setAccountReturn(false); setAccountStep(false); }}>
            {t('common.back')}
          </Button>
        </div>
      </main>
    </div>
  );

  return (
    <div className="u-root u-onb">
      <BoardTraces />
      <header className="u-onb__top">
        <Logo size={30} />
        <Button variant="ghost" onClick={skip} disabled={busy}>
          {replay ? t('onboarding.replay.cancel') : t('onboarding.skipSetup')}
        </Button>
      </header>

      <main className="u-onb__main" id="u-onb-main">
        <div className="u-onb__progress">
          <TraceProgress step={step} label={t('onboarding.progressLabel')} valueText={stepText} />
          <span className="u-onb__stepof" aria-hidden="true">{stepText}</span>
        </div>

        <section key={step} className="u-onb__step u-rise-in" aria-labelledby={headingId}>
          {step === 1 && (
            <div className="u-onb__welcome">
              <Avatar size={112} state="happy" />
              <p className="u-onb__eyebrow">{t('onboarding.welcome')}</p>
            </div>
          )}
          <h1 id={headingId} ref={heading} tabIndex={-1} className="u-onb__title">
            {t(titleKey)}
          </h1>
          {step === 1 && <p className="u-onb__lead">{t('bench.goal')} {t('onboarding.language.subtitle')}</p>}

          {step === 1 && (
            <div role="radiogroup" aria-labelledby={headingId} className="u-onb__langs">
              {LANGUAGE_CARDS.map((c) => (
                <OptionCard
                  key={c.lang}
                  large
                  name="onb-lang"
                  value={c.lang}
                  lang={c.lng}
                  checked={lang === c.lang}
                  onSelect={() => pickLanguage(c.lang)}
                  title={c.native}
                  hint={c.invite}
                />
              ))}
            </div>
          )}

          {step === 2 && (
            <div role="radiogroup" aria-labelledby={headingId} className="u-onb__options">
              {EXPERIENCE_OPTIONS.map((o) => (
                <OptionCard
                  key={o.value}
                  name="onb-experience"
                  value={o.value}
                  checked={experience === o.value}
                  onSelect={() => setExperience(o.value)}
                  icon={o.icon}
                  title={t(`onboarding.experience.${o.key}`)}
                  hint={t(`onboarding.experience.${o.key}Hint`)}
                />
              ))}
            </div>
          )}

          {step === 3 && (
            <div role="radiogroup" aria-labelledby={headingId} className="u-onb__options">
              {PREFERENCE_OPTIONS.map((o) => (
                <OptionCard
                  key={o.value}
                  name="onb-preference"
                  value={o.value}
                  checked={preference === o.value}
                  onSelect={() => setPreference(o.value)}
                  icon={o.icon}
                  title={t(`onboarding.preference.${o.key}`)}
                  hint={t(`onboarding.preference.${o.key}Hint`)}
                />
              ))}
            </div>
          )}

          {step === 4 && (
            <div className="u-onb__final">
              <div className="u-onb__hero" aria-hidden="true">
                <LedIllustration size={88} />
              </div>
              <p className="u-onb__lead">{t('onboarding.start.body')}</p>
              <div className="u-onb__field">
                <label htmlFor={nameId} className="u-onb__label">{t('onboarding.start.nameLabel')}</label>
                <input
                  id={nameId}
                  className="u-onb__input"
                  type="text"
                  value={account.signedIn ? account.name ?? name : name}
                  readOnly={account.signedIn}
                  maxLength={40}
                  autoComplete="given-name"
                  aria-describedby={nameHintId}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void start();
                  }}
                />
                <p id={nameHintId} className="u-onb__hintline">{t('onboarding.start.nameHint')}</p>
              </div>
              {replay && (
                <Button variant="secondary" onClick={startTopicOne} disabled={busy}>
                  {t('onboarding.start.cta')}
                </Button>
              )}
              <p className="u-onb__notice">
                <HardDrive size={18} aria-hidden="true" />
                <span>{t('onboarding.start.deviceNotice')}</span>
              </p>
            </div>
          )}
        </section>

        <div className="u-onb__nav">
          {step > 1 ? (
            <Button variant="ghost" size="lg" leadingIcon={<ArrowLeft size={18} />} onClick={() => setStep(step - 1)} disabled={busy}>
              {t('common.back')}
            </Button>
          ) : (
            <span />
          )}
          {step < TOTAL ? (
            <Button variant="primary" size="lg" trailingIcon={<ArrowRight size={18} />} onClick={() => {
              if (step === 1 && !replay && account.configured && !account.signedIn) setAccountStep(true);
              else setStep(step + 1);
            }}>
              {t('common.next')}
            </Button>
          ) : (
            <Button variant="primary" size="lg" trailingIcon={<ArrowRight size={18} />} loading={busy} onClick={start}>
              {replay ? t('onboarding.replay.save') : t('onboarding.start.cta')}
            </Button>
          )}
        </div>
      </main>
    </div>
  );
}

/** /onboarding: minimal chrome (logo, step indicator), no navigation shell. */
export function Onboarding() {
  return (
    <UstaadProviders>
      <OnboardingFlow />
    </UstaadProviders>
  );
}

export default Onboarding;
