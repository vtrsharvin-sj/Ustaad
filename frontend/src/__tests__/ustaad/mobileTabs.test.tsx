// @vitest-environment jsdom
/** Task 7.9: mobile tab bar semantics, per-kind defaults, focus mode store and fullscreen support check. */
import { afterEach, beforeEach, expect, it } from 'vitest';
import { act, createElement, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { fullscreenSupported } from '../../ustaad/components/Workspace/FocusMode';
import { MobileTabs, useTutorBadge } from '../../ustaad/components/Workspace/MobileTabs';
import {
  defaultMobileTab,
  layoutForTopic,
  MOBILE_TABS,
  TUTOR_WIDTH_STANDARD,
  tutorWidthFor,
  type MobileTab,
  type TopicKind,
} from '../../ustaad/core/layout';
import { announceTutorMessage } from '../../ustaad/services/tutorEvents';
import { useUstaadLayoutStore } from '../../ustaad/stores/useUstaadLayoutStore';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = '';
});
beforeEach(() => sessionStorage.clear());

function Harness({ initial = 'canvas' as MobileTab }) {
  const [tab, setTab] = useState<MobileTab>(initial);
  const badge = useTutorBadge(tab);
  return createElement(MobileTabs, { value: tab, onChange: setTab, tutorBadge: badge });
}
async function mount(initial?: MobileTab) {
  root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () => root!.render(createElement(Harness, { initial })));
}
const tabs = () => [...document.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
const selected = () => tabs().find((t) => t.getAttribute('aria-selected') === 'true')?.dataset.tab;
const key = (el: Element, k: string) =>
  act(async () => {
    el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  });

it('is a tablist of four tabs with exactly one in the tab order', async () => {
  await mount('code');
  expect(document.querySelector('[role="tablist"]')).not.toBeNull();
  expect(tabs().map((t) => t.dataset.tab)).toEqual(['canvas', 'code', 'tutor', 'console']);
  expect(tabs().filter((t) => t.tabIndex === 0).map((t) => t.dataset.tab)).toEqual(['code']);
  expect(selected()).toBe('code');
});

it('moves and selects with arrows, wraps, and supports Home and End', async () => {
  await mount('canvas');
  await key(tabs()[0], 'ArrowRight');
  expect(selected()).toBe('code');
  expect(document.activeElement).toBe(tabs()[1]);
  await key(tabs()[1], 'End');
  expect(selected()).toBe('console');
  await key(tabs()[3], 'ArrowRight');
  expect(selected()).toBe('canvas');
  await key(tabs()[0], 'ArrowLeft');
  expect(selected()).toBe('console');
  await key(tabs()[3], 'Home');
  expect(selected()).toBe('canvas');
});

it('shows the new-message dot on the Tutor tab until it is opened', async () => {
  await mount('canvas');
  expect(document.querySelector('[data-testid="tutor-badge"]')).toBeNull();
  await act(async () => announceTutorMessage());
  expect(document.querySelector('[data-testid="tutor-badge"]')).not.toBeNull();
  await act(async () => tabs()[2].click());
  expect(document.querySelector('[data-testid="tutor-badge"]')).toBeNull();
  // A message while the Tutor tab is open leaves no dot.
  await act(async () => announceTutorMessage());
  expect(document.querySelector('[data-testid="tutor-badge"]')).toBeNull();
});

it('opens each topic kind on its own tab', () => {
  const want: Record<TopicKind, MobileTab> = { theory: 'tutor', practical: 'canvas', programming: 'code', assessment: 'tutor' };
  for (const kind of Object.keys(want) as TopicKind[]) expect(defaultMobileTab(kind)).toBe(want[kind]);
  for (const kind of Object.keys(want) as TopicKind[]) expect(MOBILE_TABS).toContain(defaultMobileTab(kind));
});

it('gives theory and assessment topics a wider tutor on desktop and tablet, never on mobile', () => {
  expect(tutorWidthFor('theory', 'desktop')).toBeGreaterThan(TUTOR_WIDTH_STANDARD);
  expect(tutorWidthFor('assessment', 'desktop')).toBeGreaterThan(TUTOR_WIDTH_STANDARD);
  expect(tutorWidthFor('theory', 'tablet')).toBeGreaterThan(TUTOR_WIDTH_STANDARD);
  expect(tutorWidthFor('practical', 'desktop')).toBe(TUTOR_WIDTH_STANDARD);
  expect(tutorWidthFor('programming', 'desktop')).toBe(TUTOR_WIDTH_STANDARD);
  expect(tutorWidthFor('theory', 'mobile')).toBe(TUTOR_WIDTH_STANDARD);
});

it('hides the editor outside programming topics except on a code step', () => {
  expect(layoutForTopic('practical', 'run', 'beginner', 'desktop')?.editor).toBe('hidden');
  expect(layoutForTopic('theory', 'run', 'beginner', 'desktop')?.editor).toBe('hidden');
  expect(layoutForTopic('programming', 'run', 'beginner', 'desktop')?.editor).toBe('split');
  expect(layoutForTopic('programming', 'code', 'beginner', 'desktop')?.editor).toBe('split');
  expect(layoutForTopic('assessment', 'code', 'beginner', 'desktop')?.editor).toBe('split');
  expect(layoutForTopic('practical', 'run', 'advanced', 'desktop')).toBeNull();
});

it('keeps focus mode for the browser session', () => {
  useUstaadLayoutStore.getState().setFocusMode(true);
  expect(sessionStorage.getItem('ustaad-focus-mode')).toBe('1');
  useUstaadLayoutStore.getState().setFocusMode(false);
  expect(sessionStorage.getItem('ustaad-focus-mode')).toBeNull();
});

it('reports fullscreen as unsupported when the browser lacks the API', () => {
  // jsdom implements neither requestFullscreen nor fullscreenEnabled.
  expect(fullscreenSupported(document)).toBe(false);
});
