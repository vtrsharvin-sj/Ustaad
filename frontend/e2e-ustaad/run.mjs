// Minimal runner: `npm run e2e:ustaad [-- name-filter]`.
// Executes every `*.spec.mjs` in this folder (optionally filtered by name).
// Each spec default-exports `async ({ chromium, config }) => void` and throws on failure.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import config from './playwright.config.mjs';

const dir = path.dirname(fileURLToPath(import.meta.url));
const filter = process.argv[2];
const specs = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith('.spec.mjs') && (!filter || f.includes(filter)))
  .sort();

if (specs.length === 0) {
  console.log(`No Ustaad e2e specs found${filter ? ` matching "${filter}"` : ''}.`);
  process.exit(0);
}

let failed = 0;
for (const file of specs) {
  try {
    const mod = await import(pathToFileURL(path.join(dir, file)).href);
    await mod.default({ chromium, config });
    console.log(`PASS ${file}`);
  } catch (err) {
    failed++;
    console.error(`FAIL ${file}\n${err?.stack ?? err}`);
  }
}
process.exit(failed ? 1 : 0);
