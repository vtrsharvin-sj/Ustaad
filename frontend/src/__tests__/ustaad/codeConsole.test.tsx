// @vitest-environment jsdom
/** Task 7.10: key lines, Monaco theme tokens, console auto-open on compile errors, console dock. */
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { keyLines } from '../../ustaad/core/keyLines';
import { USTAAD_MONACO_TOKENS } from '../../ustaad/editor/ustaadMonaco';
import { ConsoleDock } from '../../ustaad/components/Workspace/ConsoleDock';
import { useConsoleAutoOpen } from '../../ustaad/hooks/useConsoleAutoOpen';
import { useUstaadLayoutStore } from '../../ustaad/stores/useUstaadLayoutStore';
import { useCompileLogsStore } from '../../store/useCompileLogsStore';
import { getLesson } from '../../ustaad/lessons';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('keyLines', () => {
  it('finds the lines that do the visible work, 1-based', () => {
    const code = [
      'int led = 13;',
      'void setup() {',
      '  pinMode(led, OUTPUT);',
      '  Serial.begin(9600);',
      '}',
      'void loop() {',
      '  digitalWrite(led, HIGH);',
      '  delay(500);',
      '  Serial.println("hi");',
      '  int v = map(analogRead(A0), 0, 1023, 0, 255);',
      '  servo.attach(9);',
      '}',
    ].join('\n');
    expect(keyLines(code)).toEqual([3, 7, 8, 9, 10, 11]);
  });

  it('ignores comments and text in strings, and handles CRLF', () => {
    const code = '// delay(10);\r\n/* digitalWrite(1,1);\r\n tone(3,4); */\r\nSerial.print("delay(5)");\r\nx = 1; // pinMode(1,2)\r\n';
    expect(keyLines(code)).toEqual([4]);
  });

  it('returns nothing for empty code and is ascending and unique for every topic', () => {
    expect(keyLines('')).toEqual([]);
    const l = getLesson('l4')!;
    for (const step of l.steps) {
      const lines = keyLines(String((step as { code?: string }).code ?? (l as { code?: string }).code ?? ''));
      expect([...lines].sort((a, b) => a - b)).toEqual(lines);
      expect(new Set(lines).size).toBe(lines.length);
    }
  });
});

describe('Monaco theme tokens', () => {
  it('match tokens.css for both themes', () => {
    const css = fs.readFileSync(path.resolve(__dirname, '../../ustaad/design/tokens.css'), 'utf8');
    const pairs: [keyof typeof USTAAD_MONACO_TOKENS.dark, string][] = [
      ['bg', '--u-bg'], ['surface', '--u-surface'], ['surface2', '--u-surface-2'], ['border', '--u-border'],
      ['text', '--u-text'], ['textMuted', '--u-text-muted'], ['primary', '--u-primary'],
      ['accent', '--u-accent'], ['success', '--u-success'], ['xp', '--u-xp'], ['danger', '--u-danger'],
    ];
    const lightAt = css.indexOf("[data-theme='light']");
    expect(lightAt).toBeGreaterThan(0);
    const bodies = {
      dark: css.slice(0, css.indexOf('}', css.indexOf('--u-bg:'))),
      light: css.slice(lightAt, css.indexOf('}', lightAt)),
    } as const;
    for (const theme of ['dark', 'light'] as const) {
      for (const [key, v] of pairs) {
        const m = new RegExp(v + ':\\s*(#[0-9a-fA-F]{6})\\s*;').exec(bodies[theme]);
        expect(m, theme + ' ' + v).not.toBeNull();
        expect(m![1].toLowerCase(), theme + ' ' + v).toBe(USTAAD_MONACO_TOKENS[theme][key]);
      }
    }
  });
});

let root: Root | null = null;
const err = (message: string) => ({ timestamp: new Date(), type: 'error' as const, message });
function Probe({ enabled }: { enabled: boolean }) {
  useConsoleAutoOpen(enabled);
  return null;
}
beforeEach(() => {
  useCompileLogsStore.getState().clear();
  useUstaadLayoutStore.getState().applyDefaults({ consoleOpen: false });
});
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = '';
});
async function mount(el: ReturnType<typeof createElement>) {
  root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () => root!.render(el));
}

describe('console auto-open', () => {
  it('opens the console when a compile error is logged in Ustaad mode, without marking an override', async () => {
    await mount(createElement(Probe, { enabled: true }));
    await act(async () => useCompileLogsStore.getState().appendLogs([{ timestamp: new Date(), type: 'info', message: 'Compiling' }]));
    expect(useUstaadLayoutStore.getState().consoleOpen).toBe(false);
    await act(async () => useCompileLogsStore.getState().appendLogs([err("expected ';'")]));
    expect(useUstaadLayoutStore.getState().consoleOpen).toBe(true);
    expect(useUstaadLayoutStore.getState().userOverride).toBe(false);
  });

  it('does nothing outside Ustaad mode', async () => {
    await mount(createElement(Probe, { enabled: false }));
    await act(async () => useCompileLogsStore.getState().appendLogs([err('x')]));
    expect(useUstaadLayoutStore.getState().consoleOpen).toBe(false);
  });
});

describe('ConsoleDock', () => {
  it('labels the output tab, shows the error count and collapses through the store', async () => {
    useCompileLogsStore.getState().appendLogs([err('a'), err('b')]);
    useUstaadLayoutStore.getState().applyDefaults({ consoleOpen: true });
    await mount(createElement(ConsoleDock, null, createElement('div', { id: 'inner' }, 'content')));
    const dock = document.querySelector('[data-testid=console-dock]')!;
    expect(dock.textContent).toContain('Output');
    expect(dock.textContent).toContain('Serial monitor');
    expect(dock.querySelector('.u-dock__badge')?.textContent).toBe('2');
    expect(dock.querySelector('#inner')).not.toBeNull();
    await act(async () => (dock.querySelector('[data-testid=dock-collapse]') as HTMLElement).click());
    expect(useUstaadLayoutStore.getState().consoleOpen).toBe(false);
  });
});
