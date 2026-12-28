// Task 17.3 / 17.7 bundle checks on a production build (run `npx vite build` first).
//  1. What '/' loads before anything is lazy-loaded (index.html entry + modulepreloads + their static imports)
//     must not contain Monaco, avr8js, rp2040js or ngspice.
//  2. The production bundle contains no Sarvam API key ('sk_' secrets) and no Teacher-mode unlock path.
// Usage: node scripts/check-ustaad-chunks.mjs [distDir]   (exit code 1 on any failure)
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
if (!existsSync(join(dist, 'index.html'))) {
  console.error(`No build in ${dist}. Run "npx vite build" first.`);
  process.exit(2);
}
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const assets = join(dist, 'assets');
const start = [...html.matchAll(/(?:src|href)="\/assets\/([^"]+\.js)"/g)].map((m) => m[1]);

// Static imports only: `import"./x.js"`, `from"./x.js"`, `import{a}from"./x.js"`. Dynamic import("./x.js") is lazy.
const STATIC = /(?:^|[;\s}])import\s*(?:[\w${},*\s]+from\s*)?["']\.\/([^"']+\.js)["']|(?:^|[;\s}])export\s*[\w${},*\s]*from\s*["']\.\/([^"']+\.js)["']/g;
const seen = new Set();
const queue = [...start];
while (queue.length) {
  const f = queue.shift();
  if (seen.has(f) || !existsSync(join(assets, f))) continue;
  seen.add(f);
  const src = readFileSync(join(assets, f), 'utf8');
  // Only the module header holds static imports in Rollup output; scanning the whole file would catch strings.
  for (const m of src.slice(0, 20000).matchAll(STATIC)) queue.push(m[1] ?? m[2]);
}

// Markers of the libraries' own code, not of their names: the small @monaco-editor/loader (which only fetches
// Monaco from /monaco/vs at runtime) and example texts that mention "ngspice" are allowed on '/'.
const MARKERS = {
  monaco: [/StandaloneCodeEditor/, /ICodeEditorService/],
  avr8js: [/\bAVRIOPort\b/, /\bavrInstruction\b/, /portBConfig/],
  rp2040js: [/rp2040js/, /RP2040_BOOTROM|bootrom.*rp2040/i],
  ngspice: [/ngspice[\w-]*\.wasm/i, /ngspice-interactive-worker/],
};
// The mcu-emulators and spice-wasm chunks hold those libraries; the initial load must not include them.
const LAZY_CHUNKS = [/^mcu-emulators-/, /^spice-wasm-/, /^monaco/];
let failed = 0;
const initial = [...seen];
let bytes = 0;
const hits = {};
for (const f of initial) {
  const src = readFileSync(join(assets, f), 'utf8');
  bytes += src.length;
  for (const [lib, res] of Object.entries(MARKERS)) {
    if (res.some((r) => r.test(src))) (hits[lib] ??= []).push(f);
  }
}
console.log(`'/' loads ${initial.length} chunk(s) up front, ${(bytes / 1024).toFixed(0)} KB:`);
for (const f of initial) console.log(`  ${f}`);
for (const f of initial) {
  if (LAZY_CHUNKS.some((r) => r.test(f))) {
    failed++;
    console.log(`FAIL ${f} is loaded up front`);
  }
}
for (const lib of Object.keys(MARKERS)) {
  if (hits[lib]) {
    failed++;
    console.log(`FAIL ${lib} is in the initial load (${hits[lib].join(', ')})`);
  } else console.log(`ok   ${lib} is not in the initial load`);
}

// Secrets and Teacher mode in the whole production bundle.
const all = readdirSync(assets).filter((f) => f.endsWith('.js'));
const SECRET = /\bsk_[A-Za-z0-9]{16,}/;
// An unlock path: a policy that allows Teacher mode, the badge, or the toggle. The production policy
// (canUseTeacherMode: () => false) and the translated labels are allowed.
const TEACHER = /canUseTeacherMode:\(\)=>(?:!0|true)|ustaad-teacher-badge|"teacher-mode"|aria-pressed[^;]{0,80}teacherOff/;
const secretFiles = all.filter((f) => SECRET.test(readFileSync(join(assets, f), 'utf8')));
const teacherFiles = all.filter((f) => TEACHER.test(readFileSync(join(assets, f), 'utf8')));
if (secretFiles.length) {
  failed++;
  console.log(`FAIL a secret-looking sk_ string is in ${secretFiles.join(', ')}`);
} else console.log(`ok   no sk_ secrets in ${all.length} JavaScript files`);
if (teacherFiles.length) {
  failed++;
  console.log(`FAIL Teacher mode code is in the production bundle: ${teacherFiles.map((f) => basename(f)).join(', ')}`);
} else console.log('ok   no Teacher-mode unlock path in the production bundle');
process.exit(failed ? 1 : 0);
