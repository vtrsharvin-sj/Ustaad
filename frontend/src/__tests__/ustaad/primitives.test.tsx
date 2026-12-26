// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import React, { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Dialog, IconButton, Tabs, ToastProvider, useToast, Button, ProgressBar, SegmentedControl } from '../../ustaad/design/components';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
function mount(node: React.ReactNode) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(node));
}
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  document.body.innerHTML = '';
});

const key = (el: Element | null, k: string, init: KeyboardEventInit = {}) =>
  act(() => { (el ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init })); });

describe('IconButton', () => {
  it('exposes its label as the accessible name', () => {
    mount(<IconButton label="Delete project" icon={<svg />} />);
    const btn = host.querySelector('button')!;
    expect(btn.getAttribute('aria-label')).toBe('Delete project');
  });
  it('shows a tooltip on keyboard focus and closes it with Escape', () => {
    mount(<IconButton label="Run" icon={<svg />} />);
    const btn = host.querySelector('button')!;
    act(() => { btn.dispatchEvent(new FocusEvent('focusin', { bubbles: true })); });
    expect(host.querySelector('[role="tooltip"]')?.textContent).toBe('Run');
    key(btn, 'Escape');
    expect(host.querySelector('[role="tooltip"]')).toBeNull();
  });
});

describe('Dialog', () => {
  const Harness: React.FC<{ onClose?: () => void }> = ({ onClose }) => {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button id="opener" onClick={() => setOpen(true)}>Open</button>
        <Dialog open={open} onClose={() => { setOpen(false); onClose?.(); }} title="Confirm"
          footer={<><Button id="a">A</Button><Button id="b">B</Button></>}>
          body
        </Dialog>
      </>
    );
  };

  it('is a labelled modal rendered in a portal, with focus moved inside', () => {
    mount(<Harness />);
    const opener = host.querySelector<HTMLButtonElement>('#opener')!;
    act(() => opener.focus());
    act(() => opener.click());
    const dlg = document.querySelector('[role="dialog"]')!;
    expect(dlg).not.toBeNull();
    expect(host.contains(dlg)).toBe(false);
    expect(dlg.getAttribute('aria-modal')).toBe('true');
    const label = document.getElementById(dlg.getAttribute('aria-labelledby')!);
    expect(label?.textContent).toBe('Confirm');
    expect(dlg.contains(document.activeElement)).toBe(true);
  });

  it('traps Tab and Shift+Tab inside the dialog', () => {
    mount(<Harness />);
    act(() => host.querySelector<HTMLButtonElement>('#opener')!.click());
    const dlg = document.querySelector('[role="dialog"]')!;
    const items = Array.from(dlg.querySelectorAll<HTMLElement>('button'));
    const first = items[0];
    const last = items[items.length - 1];
    act(() => last.focus());
    key(last, 'Tab');
    expect(document.activeElement).toBe(first);
    key(first, 'Tab', { shiftKey: true });
    expect(document.activeElement).toBe(last);
  });

  it('closes on Escape and restores focus to the opener', () => {
    let closed = 0;
    mount(<Harness onClose={() => { closed += 1; }} />);
    const opener = host.querySelector<HTMLButtonElement>('#opener')!;
    act(() => opener.focus());
    act(() => opener.click());
    key(document.activeElement, 'Escape');
    expect(closed).toBe(1);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });
});

describe('Toast', () => {
  const Trigger: React.FC = () => {
    const toast = useToast();
    return <button id="go" onClick={() => toast.show({ title: 'Saved', description: 'On this device', duration: 0 })}>go</button>;
  };

  it('announces toasts inside a polite live region and can be dismissed', () => {
    mount(<ToastProvider><Trigger /></ToastProvider>);
    const live = document.querySelector('[aria-live="polite"]');
    expect(live).not.toBeNull(); // present before any toast, so it is announced
    act(() => host.querySelector<HTMLButtonElement>('#go')!.click());
    expect(live!.textContent).toContain('Saved');
    const dismiss = live!.querySelector<HTMLButtonElement>('button')!;
    act(() => dismiss.click());
    expect(live!.textContent).not.toContain('Saved');
  });
});

describe('Tabs', () => {
  it('uses roving tabindex and arrow, Home and End keys', () => {
    mount(
      <Tabs label="Sections" items={[
        { id: 'a', label: 'A', panel: 'panel a' },
        { id: 'b', label: 'B', panel: 'panel b' },
        { id: 'c', label: 'C', panel: 'panel c' },
      ]} />,
    );
    const tabs = () => Array.from(host.querySelectorAll<HTMLElement>('[role="tab"]'));
    expect(tabs().map((t) => t.tabIndex)).toEqual([0, -1, -1]);
    expect(host.querySelector('[role="tabpanel"]')?.textContent).toBe('panel a');

    key(tabs()[0], 'ArrowRight');
    expect(tabs()[1].getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(tabs()[1]);
    expect(tabs().map((t) => t.tabIndex)).toEqual([-1, 0, -1]);
    expect(host.querySelector('[role="tabpanel"]')?.textContent).toBe('panel b');

    key(tabs()[1], 'End');
    expect(tabs()[2].getAttribute('aria-selected')).toBe('true');
    key(tabs()[2], 'ArrowRight'); // wraps
    expect(tabs()[0].getAttribute('aria-selected')).toBe('true');
    key(tabs()[0], 'ArrowLeft'); // wraps back
    expect(tabs()[2].getAttribute('aria-selected')).toBe('true');
  });
});

describe('other primitives', () => {
  it('Button loading sets aria-busy and ignores clicks', () => {
    let clicks = 0;
    mount(<Button loading onClick={() => { clicks += 1; }}>Save</Button>);
    const btn = host.querySelector('button')!;
    expect(btn.getAttribute('aria-busy')).toBe('true');
    act(() => btn.click());
    expect(clicks).toBe(0);
  });
  it('ProgressBar exposes progressbar values', () => {
    mount(<ProgressBar label="Level 1" value={3} max={10} />);
    const bar = host.querySelector('[role="progressbar"]')!;
    expect(bar.getAttribute('aria-valuenow')).toBe('3');
    expect(bar.getAttribute('aria-valuemax')).toBe('10');
  });
  it('SegmentedControl is a radiogroup with arrow-key selection', () => {
    const Seg = () => {
      const [v, setV] = useState('a');
      return <SegmentedControl label="Mode" value={v} onChange={setV} options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]} />;
    };
    mount(<Seg />);
    const radios = () => Array.from(host.querySelectorAll<HTMLElement>('[role="radio"]'));
    expect(host.querySelector('[role="radiogroup"]')).not.toBeNull();
    key(radios()[0], 'ArrowRight');
    expect(radios()[1].getAttribute('aria-checked')).toBe('true');
  });
});
