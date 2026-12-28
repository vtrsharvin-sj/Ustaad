// Lists t('key') calls in src/ustaad and src/components/ustaad whose key is missing from en/hi/ta.
// Usage: node scripts/check-ustaad-i18n-keys.mjs   (exit code 1 when a key is missing)
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dirs = [join(root, 'src/ustaad'), join(root, 'src/components/ustaad')];
const files = [];
const walk = (d) => {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(ts|tsx)$/.test(n)) files.push(p);
  }
};
dirs.forEach(walk);

const used = new Map();
const re = /\bt\(\s*['"]([a-zA-Z][\w-]*(?:\.[\w-]+)+)['"]/g;
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(re)) {
    if (!used.has(m[1])) used.set(m[1], f.slice(root.length));
  }
}

const load = (l) => JSON.parse(readFileSync(join(root, `src/ustaad/i18n/${l}.json`), 'utf8'));
const has = (obj, key) => {
  let o = obj;
  for (const part of key.split('.')) {
    if (o && typeof o === 'object' && part in o) o = o[part];
    else return false;
  }
  return true;
};
// i18next plural keys: key_one / key_other count as present.
const present = (obj, key) => has(obj, key) || has(obj, `${key}_one`) || has(obj, `${key}_other`);

let missing = 0;
for (const lng of ['en', 'hi', 'ta']) {
  const dict = load(lng);
  const miss = [...used].filter(([k]) => !present(dict, k));
  if (miss.length) {
    console.log(`\n[${lng}] ${miss.length} missing:`);
    for (const [k, f] of miss) console.log(`  ${k}   (${f})`);
  }
  missing += miss.length;
}
console.log(`\nkeys used: ${used.size}, missing entries: ${missing}`);
process.exit(missing ? 1 : 0);
