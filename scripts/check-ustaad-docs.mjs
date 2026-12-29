// Run from the repository root. No dependency installation or network access needed.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, resolve, relative } from 'node:path';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const files = [
  'README.md', 'CONTRIBUTING.md', 'SECURITY.md', 'docs/README.md',
  'docs/ustaad-demo-guide.md', 'docs/ustaad-architecture.md',
  ...readdirSync('docs/ustaad').filter(name => name.endsWith('.md')).map(name => 'docs/ustaad/' + name),
];
const read = path => readFileSync(path, 'utf8');
const tracked = new Set(execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0'));
let links = 0;
for (const file of files) {
  const text = read(file);
  for (const [, link] of text.matchAll(/(?:\]\(|(?:href|src)=")([^"\s)]+)/g)) {
    if (/^(https?:|#|mailto:)/.test(link)) continue;
    const path = resolve(dirname(file), decodeURIComponent(link.split('#')[0]));
    const key = relative('.', path).replaceAll('\\', '/');
    assert(existsSync(path) && (tracked.has(key) || [...tracked].some(f => f.startsWith(key + '/'))),
      file + ' links to a missing or untracked path: ' + key);
    links++;
  }
  assert(!text.includes('![]('), file + ' has an image without alt text');
}

const rows = read('docs/ustaad/course.md').split(/\r?\n/).filter(line => /^\| \d\d \|/.test(line));
assert.equal(rows.length, 50, 'Expected all 50 topics');
for (const [index, row] of rows.entries()) {
  const number = index + 1;
  assert.equal(Number(row.split('|')[1]), number, 'Topics must stay in order');
  assert.equal(row.includes('· Assessment'), number % 10 === 0, 'Check assessment placement at ' + number);
}
console.log('Verified ' + links + ' local links, 50 topics and 5 assessment positions.');
