// Build the bundled Arduino starters locally. Only exact matches can use a prebuild.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LESSONS } from '../src/ustaad/lessons/index';
const fqbn: Record<string,string> = {'arduino-uno':'arduino:avr:uno','arduino-nano':'arduino:avr:nano:cpu=atmega328','arduino-mega':'arduino:avr:mega'};
const results: {board:string; source:string; hex:string}[] = [];
const temp = mkdtempSync(join(tmpdir(),'ustaad-pages-'));
try {
  for (const lesson of LESSONS) {
    const board = fqbn[lesson.board];
    if (!board || lesson.id === 'l48') continue;
    const sketch = join(temp,lesson.id);
    mkdirSync(sketch);
    writeFileSync(join(sketch,lesson.id+'.ino'),lesson.code);
    execFileSync('arduino-cli',['compile','--fqbn',board,'--output-dir',join(sketch,'out'),sketch],{timeout:120000});
    const hex = readFileSync(join(sketch,'out',lesson.id+'.ino.hex'),'utf8');
    results.push({board,source:lesson.code,hex});
    console.log('Compiled',lesson.id);
  }
  if(results.length!==47) throw new Error('Unexpected starter count');
  mkdirSync('.pages-data',{recursive:true});
  writeFileSync('.pages-data/starters.json',JSON.stringify(results));
} finally {
  rmSync(temp,{recursive:true,force:true});
}
