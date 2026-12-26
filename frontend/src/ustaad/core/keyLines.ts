// Key lines of an Arduino sketch: the lines that do the visible work (pins, timing, serial, servo).
// Pure: no editor, no I/O. Line numbers are 1-based, ascending, unique.

const CALL = /\b(?:pinMode|digitalWrite|digitalRead|analogWrite|analogRead|tone|noTone|delay|delayMicroseconds|map|attach|write)\s*\(/;
const SERIAL_PRINT = /\bSerial\d?\s*\.\s*print(?:ln)?\s*\(/;

/** Strip a trailing `// comment` and string contents so a keyword inside text does not count. */
function codeOnly(line: string): string {
  return line.replace(/"(?:\\.|[^"\\])*"/g, '""').replace(/\/\/.*$/, '');
}

export function keyLines(code: string): number[] {
  const out: number[] = [];
  let inBlockComment = false;
  code.split(/\r?\n/).forEach((raw, i) => {
    let line = raw;
    if (inBlockComment) {
      const end = line.indexOf('*/');
      if (end < 0) return;
      inBlockComment = false;
      line = line.slice(end + 2);
    }
    line = codeOnly(line).replace(/\/\*.*?\*\//g, '');
    const start = line.indexOf('/*');
    if (start >= 0) {
      inBlockComment = true;
      line = line.slice(0, start);
    }
    if (CALL.test(line) || SERIAL_PRINT.test(line)) out.push(i + 1);
  });
  return out;
}
