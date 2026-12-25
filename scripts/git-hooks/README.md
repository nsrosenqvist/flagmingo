# Git hooks

`pnpm install` installs them: the root package's `prepare` runs `install.ts`, which sets `core.hooksPath` to this folder. It
does nothing in CI or outside a git checkout. pnpm skips `prepare` when the install is already up to date; `node scripts/git-hooks/install.ts`
installs them by hand. Each hook is a shell shim that runs its `.ts` file under Node; the decisions are plain
functions, tested in `tools/docs/test/gitHooks.test.ts`.

- **pre-commit** formats the staged files with oxfmt (the root's pinned devDependency, `.oxfmtrc.json` and
  `.editorconfig`) and stages the result. It formats each staged file whole, and quietly; it stops the commit only when
  oxfmt fails (a syntax error), printing why, with the index as it was. A file staged only in part keeps its unstaged
  lines: the staged version is formatted and committed, then oxfmt formats the working file too, so the next commit's
  diff doesn't undo the formatting. Without oxfmt installed it warns and commits as is.
- **post-commit** finishes `git commit <paths>`: git commits those from a temporary index, so pre-commit records what it
  formatted there and post-commit gives the real index the same blobs (`onlyCommit.ts`); `git status` then shows nothing.
- **commit-msg** refuses a message without a body: a subject, a blank line, then at least one line that isn't a
  comment or a trailer. A merge's commit (`MERGE_HEAD`) and `fixup!`, `squash!` and `amend!` commits go through.
- **pre-push** refuses a push to `origin`'s `main` while a run of CI is
  queued or in progress (a push cancels it), naming it with its link. A release or deploy workflow joins the list in
  `pushGuard.ts` when there is one. When `gh` can't say
  (not installed, signed out, offline), it warns and lets the push go. `ALLOW_PUSH_DURING_CI=1` overrides it.

Without `node` on the hook's `PATH` (a GUI client), each shim warns and lets git go on.

`git commit --no-verify` and `git push --no-verify` skip the checks (post-commit has nothing to do then).
