// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it } from 'vitest';
import { LedLab } from '../../ustaad/components/LedLab';
import { UstaadI18nProvider } from '../../ustaad/i18n/UstaadI18nProvider';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it('updates the LED current, target and explanation at both supply voltages', async () => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const click = (selector: string) => act(() => document.querySelector<HTMLButtonElement>(selector)!.click());
  const hint = () => document.querySelector<HTMLElement>('.led-hint')!;
  try {
    await act(async () => root.render(<UstaadI18nProvider><LedLab /></UstaadI18nProvider>));
    click('.led-open');
    expect(hint().textContent).toContain('4.4 mA');
    click('.led-values button:nth-child(2)');
    expect(hint().dataset.hit).toBe('true');
    expect(hint().textContent).toContain('9.1 mA');
    click('.led-supply button:last-child');
    expect(hint().dataset.hit).toBe('false');
    click('.led-values button:first-child');
    expect(hint().dataset.hit).toBe('true');
    expect(hint().textContent).toContain('5.9 mA');
    expect(document.querySelector('.led-lab details')?.textContent).toContain('1.3 V');
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});
