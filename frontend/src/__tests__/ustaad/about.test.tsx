// @vitest-environment jsdom
// Task 3.13: About and Credits lists every product, licence and link.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { MemoryRouter } from 'react-router-dom';
import { About } from '../../ustaad/pages/About';
import { UstaadI18nProvider } from '../../ustaad/i18n/UstaadI18nProvider';
import { setUstaadLanguage } from '../../ustaad/i18n/instance';
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});
const render = async () => {
  await act(async () => {
    root.render(
      <MemoryRouter>
        <UstaadI18nProvider>
          <About />
        </UstaadI18nProvider>
      </MemoryRouter>,
    );
  });
};

describe('About page', () => {
  it('lists the Sarvam products with their model ids and the key note', async () => {
    await setUstaadLanguage('en-IN');
    await render();
    const text = host.textContent ?? '';
    for (const s of [
      'Sarvam 105B', 'sarvam-105b-conversations', 'Bulbul', 'bulbul:v4-flash', 'Saaras', 'saaras:v4',
      'Mayura', 'mayura:v1', 'Sarvam Prism', 'sarvam-prism', 'stays on the Ustaad server',
    ]) expect(text, s).toContain(s);
  });

  it('shows licences and links to the right places', async () => {
    await setUstaadLanguage('en-IN');
    await render();
    const text = host.textContent ?? '';
    for (const s of ['David Montero Crespo', 'AGPLv3', 'MIT', 'SIL OFL 1.1', 'COMMERCIAL_LICENSE.md', '@wokwi/elements', 'avr8js', 'rp2040js', 'Noto Sans Tamil'])
      expect(text, s).toContain(s);
    const hrefs = [...host.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    for (const h of [
      'https://github.com/davidmonterocrespo24/velxio',
      'https://github.com/wokwi/wokwi-elements',
      'https://github.com/wokwi/avr8js',
      'https://github.com/wokwi/rp2040js',
      'https://github.com/vtrsharvin-sj/Ustaad',
      'https://www.gnu.org/licenses/agpl-3.0.html',
    ]) expect(hrefs, h).toContain(h);
    expect(hrefs.some(h => h?.startsWith('/learn/') && h.includes('simulator=1'))).toBe(true);
    for (const a of host.querySelectorAll('a[href^="http"]')) {
      expect(a.getAttribute('target')).toBe('_blank');
      expect(a.getAttribute('rel')).toContain('noopener');
    }
  });

  it('renders in Tamil with product names untranslated', async () => {
    await setUstaadLanguage('ta-IN');
    await render();
    const text = host.textContent ?? '';
    expect(text).toContain('அறிமுகம்');
    expect(text).toContain('Sarvam 105B');
    await setUstaadLanguage('en-IN');
  });
});

