import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { LESSONS } from '../../ustaad/lessons';
import { ILLUSTRATIONS, Illustration } from '../../ustaad/design/illustrations';
import { Avatar } from '../../ustaad/design/Avatar';

describe('illustrations', () => {
  it('resolves every lesson illustration id to a component', () => {
    expect(LESSONS).toHaveLength(50);
    for (const l of LESSONS) expect(ILLUSTRATIONS[l.illustration], l.id).toBeTypeOf('function');
  });

  it('is decorative without a title and labelled with one', () => {
    const plain = renderToStaticMarkup(createElement(Illustration, { id: 'led' }));
    expect(plain).toContain('aria-hidden="true"');
    expect(plain).not.toContain('<title>');
    const named = renderToStaticMarkup(createElement(Illustration, { id: 'led', title: 'An LED' }));
    expect(named).toContain('role="img"');
    expect(named).toContain('<title>An LED</title>');
  });

  it('renders the four avatar states', () => {
    for (const state of ['idle', 'thinking', 'happy', 'concerned'] as const) {
      expect(renderToStaticMarkup(createElement(Avatar, { state, label: 'Ustaad' }))).toContain(`data-state="${state}"`);
    }
  });
});
