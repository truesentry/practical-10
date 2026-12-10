import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

let errors = 0;
let warnings = 0;

for (const directory of ['src', 'test', 'examples', 'scripts']) {
  for (const name of readdirSync(directory)) {
    if (!/\.m?js$/.test(name)) continue;
    const file = join(directory, name);
    const syntax = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
    if (syntax.status !== 0) {
      errors++;
      console.error(syntax.stderr || syntax.error);
    }
    const lines = readFileSync(file, 'utf8').split('\n');
    for (const [index, line] of lines.entries()) {
      const location = `${file}:${index + 1}`;
      if (/[\t ]+$/.test(line) || /^\t/.test(line)) {
        errors++;
        console.error(`${location} error: use spaces for indentation and remove trailing whitespace`);
      }
      if (line.length > 110) {
        warnings++;
        console.warn(`${location} warning: line exceeds 110 characters`);
      }
    }
  }
}
console.log(`Lint: ${errors} error(s), ${warnings} warning(s)`);
process.exitCode = errors ? 1 : 0;
