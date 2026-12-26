// @vitest-environment jsdom
// Reproduces the reported "TypeError: createPortal is not a function" (task 1.14).
// Commit 62e7f50 imported createPortal from 'react'; it is only exported by 'react-dom'.
import { describe, it, expect } from 'vitest';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { renderToString } from 'react-dom/server';

describe('createPortal root cause', () => {
  it("'react' does not export createPortal, 'react-dom' does", () => {
    expect((React as Record<string, unknown>).createPortal).toBeUndefined();
    expect(typeof ReactDOM.createPortal).toBe('function');
  });

  it("a component that imports it from 'react' throws the reported TypeError", () => {
    const { createPortal } = React as unknown as { createPortal: (...a: unknown[]) => unknown };
    const Broken = () => createPortal(React.createElement('div'), document.body) as React.ReactElement;
    expect(() => renderToString(React.createElement(Broken))).toThrow(/createPortal is not a function/);
  });
});
