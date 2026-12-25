import { applyToRealIndex } from './onlyCommit.ts';

// After `git commit <paths>`: the real index gets the formatted blobs the commit holds (onlyCommit.ts).
applyToRealIndex(process.cwd());
