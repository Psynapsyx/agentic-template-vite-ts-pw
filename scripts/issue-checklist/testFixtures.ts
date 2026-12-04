// Issue bodies shared by the issue-checklist tests.

/**
 * #60's body when it was closed: its criteria sat under a bold label rather
 * than a heading, so the checklist missed the last, unticked box.
 */
export const ISSUE_60_BODY = [
  '**Problem:** release-please writes `.release-please-manifest.json` as compact JSON (`{".":"0.1.0"}`), which fails `npm run format:check` on the Release PR (#59, run 44401526848). Because `Lint, test and build` is a required check, the Release PR can\'t be merged.',
  '',
  '`CHANGELOG.md` is already in `.prettierignore` for the same reason; the manifest was missed because on `main` it is `{}`, which Prettier accepts.',
  '',
  '**Acceptance criteria:**',
  '',
  '- [x] `.release-please-manifest.json` is listed in `.prettierignore` alongside `CHANGELOG.md`',
  '- [x] `npm run format:check` passes on `main`',
  '- [ ] Re-running CI on the Release PR passes the "Check formatting" step',
].join('\n');
