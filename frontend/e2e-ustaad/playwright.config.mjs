// Shared configuration for the Ustaad browser tests.
// Uses the locally installed Chromium (playwright's own browser cache,
// %LOCALAPPDATA%\ms-playwright). No browser is downloaded by this project.
import fs from 'node:fs';
import path from 'node:path';

export const BASE_URL = process.env.USTAAD_BASE_URL ?? 'http://localhost:5173';

export const VIEWPORTS = [
  { name: '1920x1080', width: 1920, height: 1080 },
  { name: '1366x768', width: 1366, height: 768 },
  { name: '1280x720', width: 1280, height: 720 },
  { name: '768x1024', width: 768, height: 1024 },
  { name: '390x844', width: 390, height: 844 },
  { name: '360x800', width: 360, height: 800 },
];

/** Newest installed full Chromium executable, or undefined to let playwright pick. */
export function chromiumExecutable() {
  if (process.env.USTAAD_CHROMIUM) return process.env.USTAAD_CHROMIUM;
  const root =
    process.env.PLAYWRIGHT_BROWSERS_PATH ??
    path.join(process.env.LOCALAPPDATA ?? '', 'ms-playwright');
  if (!fs.existsSync(root)) return undefined;
  const dirs = fs
    .readdirSync(root)
    .filter((d) => /^chromium-\d+$/.test(d))
    .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
  for (const d of dirs) {
    const exe = path.join(root, d, 'chrome-win64', 'chrome.exe');
    const exeLinux = path.join(root, d, 'chrome-linux', 'chrome');
    if (fs.existsSync(exe)) return exe;
    if (fs.existsSync(exeLinux)) return exeLinux;
  }
  return undefined;
}

export default {
  baseUrl: BASE_URL,
  viewports: VIEWPORTS,
  launchOptions: { headless: true, executablePath: chromiumExecutable() },
};
