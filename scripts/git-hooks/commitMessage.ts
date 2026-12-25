/**
 * The commit-msg hook's rule (AGENTS.md, "Commit messages have a descriptive subject and a body"): a subject, a blank line,
 * then at least one line of body that isn't a trailer (`Co-Authored-By: …`, `Signed-off-by: …`). A merge (git words it; the
 * hook knows one by `MERGE_HEAD`, not by its subject) and fixup!/squash!/amend! commits (a rebase folds them away) are exempt.
 * A revert needs no exemption: git's message has a body ("This reverts commit …").
 */

/** A trailer git understands: a token, a colon, a value (`Co-Authored-By: A <a@b>`, `Claude-Session: https://…`). */
const TRAILER = /^[A-Za-z][A-Za-z0-9-]*:\s+\S/;

/** The message as git keeps it: without the `#` comment lines and without the diff `commit -v` appends. */
export function cleanMessage(raw: string): string[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const scissors = lines.findIndex((line) => /^# -+ >8 -+$/.test(line));
  return (scissors === -1 ? lines : lines.slice(0, scissors)).filter((line) => !line.startsWith('#')).map((line) => line.trimEnd());
}

/** Why the message is refused, or `undefined` when it has a body (or needs none: `merging`, a merge's commit). */
export function commitMessageProblem(raw: string, merging = false): string | undefined {
  if (merging) return undefined;
  const lines = cleanMessage(raw);
  const start = lines.findIndex((line) => line.trim() !== '');
  if (start === -1) return undefined; // git aborts an empty message itself
  const subject = lines[start] ?? '';
  if (/^(fixup! |squash! |amend! )/.test(subject)) return undefined;
  const rest = lines.slice(start + 1);
  if (rest.length > 0 && rest[0] !== '') return 'The subject runs on into a second line: put a blank line after the subject, then the body.';
  const body = rest.filter((line) => line.trim() !== '' && !TRAILER.test(line));
  if (body.length === 0) return 'The commit message has no body: after the subject and a blank line, say what changed and why.';
  return undefined;
}
