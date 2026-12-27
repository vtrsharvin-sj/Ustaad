import { Link } from 'react-router-dom';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { Bot, Mic, AudioLines, Languages, ClipboardCheck, Cpu, Library, Type, Code2, ExternalLink, ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Card, Badge } from '../design/components';
import { useUstaadT } from '../i18n/useUstaadT';
import './About.css';

const URLS = {
  velxio: 'https://github.com/davidmonterocrespo24/velxio',
  wokwi: 'https://github.com/wokwi/wokwi-elements',
  avr8js: 'https://github.com/wokwi/avr8js',
  rp2040js: 'https://github.com/wokwi/rp2040js',
  source: 'https://github.com/vtrsharvin-sj/Ustaad',
  agpl: 'https://www.gnu.org/licenses/agpl-3.0.html',
};

const AI_PRODUCTS: { name: string; model: string; icon: ReactNode; descKey: string }[] = [
  { name: 'Sarvam 105B', model: 'sarvam-105b-conversations', icon: <Bot size={18} />, descKey: 'about.aiChat' },
  { name: 'Bulbul', model: 'bulbul:v4-flash', icon: <AudioLines size={18} />, descKey: 'about.aiVoice' },
  { name: 'Saaras', model: 'saaras:v4', icon: <Mic size={18} />, descKey: 'about.aiSpeech' },
  { name: 'Mayura', model: 'mayura:v1', icon: <Languages size={18} />, descKey: 'about.aiTranslate' },
  { name: 'Sarvam Prism', model: 'sarvam-prism', icon: <ClipboardCheck size={18} />, descKey: 'about.aiGrading' },
];

function ExtLink({ href, children }: { href: string; children: ReactNode }) {
  const { t } = useUstaadT();
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="u-about__link">
      {children}
      <ExternalLink size={14} aria-hidden="true" />
      <span className="u-sr-only"> {t('about.newTab')}</span>
    </a>
  );
}

/** About and Credits: what Ustaad is, the Sarvam products it uses, and every licence and attribution. */
export function About() {
  const { t } = useUstaadT();
  useDocumentTitle(t('nav.about'));
  const libs = [
    { name: '@wokwi/elements', licence: 'MIT', href: URLS.wokwi, desc: t('about.wokwiDesc') },
    { name: 'avr8js', licence: 'MIT', href: URLS.avr8js, desc: t('about.avrDesc') },
    { name: 'rp2040js', licence: 'MIT', href: URLS.rp2040js, desc: t('about.rpDesc') },
  ];
  return (
    <div className="u-page u-about">
      <h1>{t('about.title')}</h1>
      <p className="u-page__lead">{t('about.lead')}</p>

      <section aria-labelledby="about-ai" className="u-about__section">
        <h2 id="about-ai"><Bot size={20} aria-hidden="true" /> {t('about.aiTitle')}</h2>
        <p className="u-about__intro">{t('about.aiIntro')}</p>
        <ul className="u-about__grid">
          {AI_PRODUCTS.map((p) => (
            <li key={p.name}>
              <Card className="u-about__card">
                <div className="u-about__row">
                  <span className="u-about__icon" aria-hidden="true">{p.icon}</span>
                  <strong>{p.name}</strong>
                </div>
                <code className="u-about__code">{p.model}</code>
                <p>{t(p.descKey)}</p>
              </Card>
            </li>
          ))}
        </ul>
        <p className="u-about__note">{t('about.keyNote')}</p>
      </section>

      <section aria-labelledby="about-sim" className="u-about__section">
        <h2 id="about-sim"><Cpu size={20} aria-hidden="true" /> {t('about.simTitle')}</h2>
        <Card className="u-about__card">
          <div className="u-about__row">
            <strong>{t('about.velxioBy')}</strong>
            <Badge tone="primary">AGPLv3</Badge>
          </div>
          <p>{t('about.velxioDesc')}</p>
          <p className="u-about__note">{t('about.commercialNote')}</p>
          <ExtLink href={URLS.velxio}>github.com/davidmonterocrespo24/velxio</ExtLink>
        </Card>
      </section>

      <section aria-labelledby="about-libs" className="u-about__section">
        <h2 id="about-libs"><Library size={20} aria-hidden="true" /> {t('about.libsTitle')}</h2>
        <ul className="u-about__grid">
          {libs.map((l) => (
            <li key={l.name}>
              <Card className="u-about__card">
                <div className="u-about__row">
                  <strong>{l.name}</strong>
                  <Badge tone="success">{l.licence}</Badge>
                </div>
                <p>{l.desc}</p>
                <ExtLink href={l.href}>{l.href.replace('https://', '')}</ExtLink>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="about-fonts" className="u-about__section">
        <h2 id="about-fonts"><Type size={20} aria-hidden="true" /> {t('about.fontsTitle')}</h2>
        <Card className="u-about__card">
          <div className="u-about__row">
            <strong>Inter, JetBrains Mono, Noto Sans Devanagari, Noto Sans Tamil</strong>
            <Badge tone="success">SIL OFL 1.1</Badge>
          </div>
          <p>{t('about.fontsDesc')}</p>
        </Card>
      </section>

      <section aria-labelledby="about-source" className="u-about__section">
        <h2 id="about-source"><Code2 size={20} aria-hidden="true" /> {t('about.sourceTitle')}</h2>
        <Card className="u-about__card">
          <div className="u-about__row">
            <strong>Ustaad</strong>
            <Badge tone="primary">AGPLv3</Badge>
          </div>
          <p>{t('about.sourceDesc')}</p>
          <div className="u-about__links">
            <ExtLink href={URLS.source}>{t('about.viewSource')}</ExtLink>
            <ExtLink href={URLS.agpl}>{t('about.viewLicence')}</ExtLink>
          </div>
        </Card>
      </section>

      <div className="u-page__actions">
        <Link to="/editor" className="uc uc-btn uc-btn--primary uc-btn--lg">
          {t('about.openEditor')}
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
        <Link to="/" className="uc uc-btn uc-btn--secondary uc-btn--lg">
          {t('about.back')}
        </Link>
      </div>
      <p className="u-about__note">{t('about.openEditorDesc')}</p>
    </div>
  );
}
