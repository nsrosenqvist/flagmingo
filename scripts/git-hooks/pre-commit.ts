import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatStaged } from './formatStaged.ts';
import { recordForRealIndex } from './onlyCommit.ts';

// git runs hooks at the top of the working tree; oxfmt is the root package's pinned devDependency.
const oxfmt = join(resolve(dirname(fileURLToPath(import.meta.url)), '../..'), 'node_modules', '.bin', 'oxfmt');
const result = formatStaged(process.cwd(), oxfmt);
recordForRealIndex(process.cwd(), result.kind === 'ok' ? result.formatted : []);
if (result.kind === 'skipped') console.warn(`pre-commit: ${result.reason}`);
if (result.kind === 'failed') {
  console.error(`${result.output}\n\npre-commit: oxfmt could not format the staged files (above). Fix them and commit again.`);
  process.exit(1);
}
