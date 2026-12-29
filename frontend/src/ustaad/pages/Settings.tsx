import { useEffect, useId, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import {
  Accessibility,
  Bot,
  Code2,
  Compass,
  Globe,
  GraduationCap,
  Info,
  Keyboard,
  Palette,
  RotateCcw,
  User,
  Volume2,
} from 'lucide-react';
import { Button } from '../design/components/Button';
import { SegmentedControl } from '../design/components/SegmentedControl';
import { Kbd } from '../design/components/Kbd';
import { useAiStatus } from '../hooks/useAiStatus';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useNarration } from '../hooks/useNarration';
import { usePrefs } from '../hooks/usePrefs';
import { useProgressSnapshot } from '../hooks/useProgress';
import { setUstaadLanguage, type UstaadLng } from '../i18n/instance';
import { useUstaadT } from '../i18n/useUstaadT';
import { aiStatusMessageKey } from '../services/aiStatus';
import { SPEEDS, type NarrationLang } from '../services/narration';
import { progressStore } from '../services/progressStore';
import { useAccountProfile } from '../components/AuthRoot';
import {
  EDITOR_FONT_MAX,
  EDITOR_FONT_MIN,
  type NarrationProviderPref,
  type PrefLang,
  type TextScale,
  type WiringDifficulty,
} from '../services/storage/prefs';
import { getMode, setThemeMode, subscribeTheme, type ThemeMode } from '../../lib/theme';
import { DataSection } from './settings/DataSection';
import { DeveloperSection } from './settings/DeveloperSection';
import { Field, RadioList, Section, Toggle } from './settings/parts';
import './Settings.css';

const LANGS: { lng: UstaadLng; pref: PrefLang }[] = [
  { lng: 'en', pref: 'en-IN' },
  { lng: 'hi', pref: 'hi-IN' },
  { lng: 'ta', pref: 'ta-IN' },
];

const NAME_MAX = 40;

const SECTIONS = [
  { id: 'profile', key: 'settings.profile.title' },
  { id: 'language', key: 'settings.language.title' },
  { id: 'appearance', key: 'settings.appearance.title' },
  { id: 'voice', key: 'settings.voice.title' },
  { id: 'tutor', key: 'settings.tutor.title' },
  { id: 'guidance', key: 'settings.guidance.title' },
  { id: 'editor', key: 'settings.editor.title' },
  { id: 'access', key: 'settings.access.title' },
  { id: 'shortcuts', key: 'settings.shortcuts.title' },
  { id: 'learning', key: 'settings.learning.title' },
  { id: 'data', key: 'settings.data.title' },
  { id: 'about', key: 'settings.about.title' },
] as const;

function ProfileSection() {
  const { t } = useUstaadT();
  const account = useAccountProfile();
  const { doc } = useProgressSnapshot();
  const stored = doc.profile.displayName ?? '';
  // draft is the text being typed; null means show the stored name (so an import or reload is reflected).
  const [draft, setDraft] = useState<string | null>(null);
  const name = draft ?? stored;
  const [saved, setSaved] = useState(false);
  const id = useId();

  useEffect(() => {
    if (!saved) return;
    const timer = window.setTimeout(() => setSaved(false), 3000);
    return () => window.clearTimeout(timer);
  }, [saved]);

  const commit = () => {
    const next = name.trim().slice(0, NAME_MAX);
    setDraft(null);
    if (next === stored) return;
    void progressStore.updateProfile({ displayName: next || undefined }).then(() => setSaved(true));
  };

  return (
    <Section id="profile" icon={<User size={18} />} title={t('settings.profile.title')}>
      {!account.signedIn && account.configured && (
        <div className="u-set__account">
          <p>{t('accountSetup.transferHint')}</p>
          <div className="u-set__actions">
            <Button variant="primary" onClick={account.signIn}>{t('accountSetup.signIn')}</Button>
            <Button onClick={account.signUp}>{t('accountSetup.signUp')}</Button>
          </div>
        </div>
      )}
      {account.signedIn ? (
        <div className="u-set__account">
          {account.name && <strong>{account.name}</strong>}
          {account.email && <p>{account.email}</p>}
          <p role="status">{t(account.sync === 'offline' ? 'profile.syncOffline' : account.sync === 'saving' ? 'profile.syncSaving' : 'profile.syncSaved')}</p>
          <Button onClick={account.editProfile}>{t('accountSetup.editProfile')}</Button>
          <p>{t('accountSetup.profileHint')}</p>
        </div>
      ) : <Field label={t('settings.profile.nameLabel')} hint={t('settings.profile.nameHint')} htmlFor={id}>
        <input
          id={id}
          className="u-set__input"
          value={name}
          maxLength={NAME_MAX}
          placeholder={t('settings.profile.namePlaceholder')}
          autoComplete="name"
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit();
          }}
        />
        <p className="u-set__status" role="status" aria-live="polite">{saved ? t('settings.profile.nameSaved') : ''}</p>
      </Field>}
    </Section>
  );
}

function LanguageSection() {
  const { t, lng } = useUstaadT();
  return (
    <Section id="language" icon={<Globe size={18} />} title={t('settings.language.title')}>
      <Field label={t('language.label')} hint={t('settings.language.hint')} labelId="set-lang-l">
        <SegmentedControl<UstaadLng>
          label={t('language.label')}
          value={(LANGS.find((l) => l.lng === lng)?.lng ?? 'en') as UstaadLng}
          onChange={(v) => void setUstaadLanguage(LANGS.find((l) => l.lng === v)!.pref)}
          options={LANGS.map((l) => ({ value: l.lng, label: t(`language.${l.lng}`) }))}
        />
      </Field>
    </Section>
  );
}

function AppearanceSection() {
  const { t } = useUstaadT();
  const mode = useSyncExternalStore(subscribeTheme, getMode, () => 'dark' as ThemeMode);
  return (
    <Section id="appearance" icon={<Palette size={18} />} title={t('settings.appearance.title')}>
      <Field label={t('settings.appearance.theme')} hint={t('settings.appearance.hint')}>
        <SegmentedControl<ThemeMode>
          label={t('settings.appearance.theme')}
          value={mode}
          onChange={setThemeMode}
          options={[
            { value: 'dark', label: t('settings.appearance.dark') },
            { value: 'light', label: t('settings.appearance.light') },
            { value: 'system', label: t('settings.appearance.system') },
          ]}
        />
      </Field>
    </Section>
  );
}

const TEST_ID = 'settings-voice-test';

function VoiceSection() {
  const { t, lng } = useUstaadT();
  const [prefs, update] = usePrefs();
  const nar = useNarration();
  const lang: NarrationLang = (LANGS.find((l) => l.lng === lng)?.pref ?? 'en-IN') as NarrationLang;
  const mine = nar.currentId === TEST_ID;
  const playing = mine && (nar.state === 'playing' || nar.state === 'loading');
  const failed = mine && (nar.state === 'unavailable' || nar.state === 'error');
  const noVoice = mine && nar.state === 'noVoice';
  const languageName = t(`narration.${lng === 'hi' ? 'langHi' : lng === 'ta' ? 'langTa' : 'langEn'}`);

  return (
    <Section id="voice" icon={<Volume2 size={18} />} title={t('settings.voice.title')}>
      <Toggle
        label={t('settings.voice.auto')}
        hint={t('settings.voice.autoHint')}
        checked={prefs.narration.auto}
        onChange={(auto) => update({ narration: { ...prefs.narration, auto } })}
      />
      <Field label={t('settings.voice.speed')}>
        <SegmentedControl<string>
          label={t('settings.voice.speed')}
          value={String(prefs.narration.speed)}
          onChange={(v) => nar.setSpeed(Number(v))}
          options={SPEEDS.map((s) => ({ value: String(s), label: `${s}×` }))}
        />
      </Field>
      <RadioList<NarrationProviderPref>
        legend={t('settings.voice.provider')}
        name="narration-provider"
        value={prefs.narration.provider}
        onChange={(p) => nar.setProvider(p)}
        items={[
          { value: 'auto', label: t('settings.voice.providerAuto'), desc: t('settings.voice.providerAutoDesc') },
          { value: 'sarvam', label: t('settings.voice.providerSarvam'), desc: t('settings.voice.providerSarvamDesc') },
          { value: 'browser', label: t('settings.voice.providerBrowser'), desc: t('settings.voice.providerBrowserDesc') },
        ]}
      />
      <div className="u-set__actions">
        <Button
          leadingIcon={<Volume2 size={16} />}
          onClick={() => (playing ? nar.stop() : void nar.play(t('settings.voice.sample'), lang, { id: TEST_ID }))}
        >
          {playing ? t('settings.voice.stopTest') : t('settings.voice.test')}
        </Button>
      </div>
      <p className="u-set__status" role="status" aria-live="polite">
        {playing ? t('settings.voice.testing') : failed ? t('settings.voice.testUnavailable') : noVoice ? t('narration.noVoice', { language: languageName }) : ''}
      </p>
    </Section>
  );
}

function TutorSection() {
  const { t } = useUstaadT();
  const { status, recheck } = useAiStatus();
  const [checking, setChecking] = useState(false);
  const key = aiStatusMessageKey(status);
  const message = key ? t(key) : status.state === 'available' ? t('settings.tutor.available') : t('settings.tutor.unknown');
  return (
    <Section id="tutor" icon={<Bot size={18} />} title={t('settings.tutor.title')}>
      <Field label={t('settings.tutor.status')}>
        <p className={`u-set__state u-set__state--${status.state}`} role="status" aria-live="polite" data-testid="ai-status">{message}</p>
      </Field>
      <div className="u-set__actions">
        <Button
          loading={checking}
          leadingIcon={<RotateCcw size={16} />}
          onClick={() => {
            setChecking(true);
            void recheck().finally(() => setChecking(false));
          }}
        >
          {checking ? t('settings.tutor.checking') : t('settings.tutor.checkAgain')}
        </Button>
      </div>
      <p className="u-set__hint">{t('settings.tutor.note')}</p>
    </Section>
  );
}

function GuidanceSection() {
  const { t } = useUstaadT();
  const [prefs, update] = usePrefs();
  const modeOptions = [
    { value: 'beginner' as const, label: t('settings.guidance.beginner') },
    { value: 'advanced' as const, label: t('settings.guidance.advanced') },
  ];
  return (
    <Section id="guidance" icon={<Compass size={18} />} title={t('settings.guidance.title')}>
      <RadioList<WiringDifficulty>
        legend={t('settings.guidance.wiring')}
        name="wiring-difficulty"
        value={prefs.wiringDifficulty}
        onChange={(wiringDifficulty) => update({ wiringDifficulty })}
        items={[
          { value: 'guided', label: t('wiringMode.guided'), desc: t('wiringMode.guidedDesc') },
          { value: 'practice', label: t('wiringMode.practice'), desc: t('wiringMode.practiceDesc') },
          { value: 'challenge', label: t('wiringMode.challenge'), desc: t('wiringMode.challengeDesc') },
        ]}
      />
      <p className="u-set__hint">{t('settings.guidance.wiringHint')}</p>
      <Field label={t('settings.guidance.topicsMode')} hint={t('settings.guidance.modeHint')}>
        <SegmentedControl
          label={t('settings.guidance.topicsMode')}
          value={prefs.workspaceMode}
          onChange={(workspaceMode) => update({ workspaceMode })}
          options={modeOptions}
        />
      </Field>
      <Field label={t('settings.guidance.projectsMode')}>
        <SegmentedControl
          label={t('settings.guidance.projectsMode')}
          value={prefs.projectWorkspaceMode}
          onChange={(projectWorkspaceMode) => update({ projectWorkspaceMode })}
          options={modeOptions}
        />
      </Field>
    </Section>
  );
}

function EditorSection() {
  const { t } = useUstaadT();
  const [prefs, update] = usePrefs();
  const id = useId();
  const size = prefs.editorFontSize;
  return (
    <Section id="editor" icon={<Code2 size={18} />} title={t('settings.editor.title')}>
      <Field label={t('settings.editor.fontSize')} hint={t('settings.editor.hint')} htmlFor={id}>
        <div className="u-set__range">
          <input
            id={id}
            type="range"
            min={EDITOR_FONT_MIN}
            max={EDITOR_FONT_MAX}
            step={1}
            value={size}
            aria-valuetext={t('settings.editor.fontSizeValue', { size })}
            onChange={(e) => update({ editorFontSize: Number(e.target.value) })}
          />
          <output htmlFor={id} className="u-set__range-value">{t('settings.editor.fontSizeValue', { size })}</output>
        </div>
        <pre className="u-set__code" aria-label={t('settings.editor.sample')} style={{ fontSize: size, lineHeight: `${Math.round(size * 1.55)}px` }}>
          {'void loop() {\n  digitalWrite(13, HIGH);\n  delay(500);\n}'}
        </pre>
      </Field>
    </Section>
  );
}

function AccessSection() {
  const { t } = useUstaadT();
  const [prefs, update] = usePrefs();
  return (
    <Section id="access" icon={<Accessibility size={18} />} title={t('settings.access.title')}>
      <Field label={t('settings.access.motion')} hint={t('settings.access.motionHint')}>
        <SegmentedControl<'system' | 'reduce'>
          label={t('settings.access.motion')}
          value={prefs.reduceMotion}
          onChange={(reduceMotion) => update({ reduceMotion })}
          options={[
            { value: 'system', label: t('settings.access.motionSystem') },
            { value: 'reduce', label: t('settings.access.motionReduce') },
          ]}
        />
      </Field>
      <Field label={t('settings.access.textSize')} hint={t('settings.access.textHint')}>
        <SegmentedControl<string>
          label={t('settings.access.textSize')}
          value={String(prefs.textScale)}
          onChange={(v) => update({ textScale: Number(v) as TextScale })}
          options={[
            { value: '100', label: '100%' },
            { value: '115', label: '115%' },
            { value: '130', label: '130%' },
          ]}
        />
      </Field>
      <Toggle
        label={t('settings.access.focus')}
        hint={t('settings.access.focusHint')}
        checked={prefs.highContrastFocus}
        onChange={(highContrastFocus) => update({ highContrastFocus })}
      />
    </Section>
  );
}

const SHORTCUTS: { keys: string[][]; labelKey: string }[] = [
  { keys: [['Ctrl', 'Z']], labelKey: 'settings.shortcuts.undo' },
  { keys: [['Ctrl', 'Y'], ['Ctrl', 'Shift', 'Z']], labelKey: 'settings.shortcuts.redo' },
  { keys: [['R']], labelKey: 'workspace.help.scRotate' },
  { keys: [['Delete']], labelKey: 'workspace.help.scDelete' },
  { keys: [['Ctrl', 'C'], ['Ctrl', 'V']], labelKey: 'workspace.help.scCopy' },
  { keys: [['Esc']], labelKey: 'workspace.help.scCancel' },
  { keys: [['Enter'], ['Space']], labelKey: 'settings.shortcuts.pinPick' },
  { keys: [['Tab'], ['Shift', 'Tab']], labelKey: 'settings.shortcuts.tab' },
  { keys: [['↑'], ['↓']], labelKey: 'workspace.help.scMenu' },
];

function ShortcutsSection() {
  const { t } = useUstaadT();
  return (
    <Section id="shortcuts" icon={<Keyboard size={18} />} title={t('settings.shortcuts.title')}>
      <p className="u-set__hint">{t('settings.shortcuts.hint')}</p>
      <table className="u-set__table u-set__table--keys">
        <thead>
          <tr>
            <th scope="col">{t('settings.shortcuts.shortcut')}</th>
            <th scope="col">{t('settings.shortcuts.action')}</th>
          </tr>
        </thead>
        <tbody>
          {SHORTCUTS.map((s) => (
            <tr key={s.labelKey}>
              <td>
                {s.keys.map((combo, i) => (
                  <span key={i} className="u-set__combo">
                    {i > 0 && <span aria-hidden="true"> / </span>}
                    {combo.map((k, j) => (
                      <span key={j}>
                        {j > 0 && <span aria-hidden="true">+</span>}
                        <Kbd>{k}</Kbd>
                      </span>
                    ))}
                  </span>
                ))}
              </td>
              <td>{t(s.labelKey)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  );
}

function LearningSection() {
  const { t } = useUstaadT();
  const { doc } = useProgressSnapshot();
  const id = useId();
  const goal = doc.weeklyGoal;
  const values = [1, 2, 3, 4, 5, 6, 7];
  if (!values.includes(goal)) values.push(goal);
  return (
    <Section id="learning" icon={<GraduationCap size={18} />} title={t('settings.learning.title')}>
      <Field label={t('settings.learning.goal')} hint={t('settings.learning.goalHint')} htmlFor={id}>
        <select
          id={id}
          className="u-set__select"
          value={goal}
          onChange={(e) => void progressStore.setWeeklyGoal(Number(e.target.value))}
        >
          {values.map((n) => (
            <option key={n} value={n}>{t('settings.learning.goalValue', { count: n })}</option>
          ))}
        </select>
      </Field>
      <p className="u-set__hint">{t('settings.learning.replayHint')}</p>
      <div className="u-set__actions">
        <Link to="/onboarding?replay=1" className="uc uc-btn uc-btn--secondary">
          <span className="uc-btn__icon" aria-hidden="true"><RotateCcw size={16} /></span>
          <span>{t('settings.learning.replay')}</span>
        </Link>
      </div>
    </Section>
  );
}

function AboutSection() {
  const { t } = useUstaadT();
  return (
    <Section id="about" icon={<Info size={18} />} title={t('settings.about.title')}>
      <p className="u-set__hint">{t('settings.about.desc')}</p>
      <div className="u-set__actions">
        <Link to="/about" className="uc uc-btn uc-btn--secondary"><span>{t('settings.about.link')}</span></Link>
        <Link to="/about#licences" className="uc uc-btn uc-btn--secondary"><span>{t('settings.about.licences')}</span></Link>
      </div>
    </Section>
  );
}

/** Settings: every preference Ustaad has, grouped, labelled and saved on this device. */
export function Settings() {
  const { t } = useUstaadT();
  useDocumentTitle(t('nav.settings'));
  return (
    <div className="u-page u-set">
      <h1>{t('settings.title')}</h1>
      <p className="u-page__lead">{t('settings.lead')}</p>

      <nav className="u-set__jump" aria-label={t('settings.jump')}>
        <ul>
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  const el = document.getElementById(s.id);
                  el?.scrollIntoView({ block: 'start' });
                  el?.querySelector<HTMLElement>('h2')?.setAttribute('tabindex', '-1');
                  el?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
                }}
              >
                {t(s.key)}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="u-set__grid">
        <ProfileSection />
        <LanguageSection />
        <AppearanceSection />
        <VoiceSection />
        <TutorSection />
        <GuidanceSection />
        <EditorSection />
        <AccessSection />
        <ShortcutsSection />
        <LearningSection />
        <DataSection />
        <AboutSection />
        <DeveloperSection />
      </div>
    </div>
  );
}
