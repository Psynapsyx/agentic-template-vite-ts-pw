<!--
  Paste everything below this comment into the new repo's first issue, with a
  title like "[Task] Set up the project from the template".

  The "- [ ]" checkboxes matter: the reopen workflow
  (.github/workflows/issue-checklist.yml) reopens the issue if it's closed with
  any of them unticked.

  Each step is explained in "Using this template" in the template's README.
  Keep the two lists in step.
-->

### What needs doing

Set up this repo, made from [the template](https://github.com/Psynapsyx/agentic-template-vite-ts-pw), as a project of its own. Follow the steps in [Using this template](https://github.com/Psynapsyx/agentic-template-vite-ts-pw#start-a-new-project) in the template's README.

### Done when

- [ ] `npm run autodev:defaults` has been run and its result committed, so `autodev.json` starts at the template's defaults (the template repo's own values may differ on purpose)
- [ ] Every placeholder in the [Placeholders table](https://github.com/Psynapsyx/agentic-template-vite-ts-pw#placeholders) is filled in, and `git grep "TODO(template)"` finds nothing
- [ ] The release files are reset: `version` in `package.json` is `0.1.0` (and `package-lock.json` matches), `CHANGELOG.md` is deleted, and `.release-please-manifest.json` is `{}`
- [ ] `.template-version` is removed from `extra-files` in `release-please-config.json` and from the release-please files listed in `AGENTS.md`, and still holds the template version this repo was made from
- [ ] A copy of the template's board is linked to this repo, its URL is in `CLAUDE.md`, and its auto-add workflow is on (if used)
- [ ] The board copy has a Start date field and no items, and the `BOARD_TOKEN` secret is set (see `docs/REPO_SETTINGS.md#board-token`)
- [ ] GitHub Pages is on, with **Source: GitHub Actions**
- [ ] The labels are created with `scripts/setup-labels.ps1`
- [ ] The `Protect main` ruleset is imported from `docs/rulesets/protect-main.json`
- [ ] The release GitHub App is installed on this repo, and the `RELEASE_APP_CLIENT_ID` variable and `RELEASE_APP_PRIVATE_KEY` secret are set
- [ ] The other settings in `docs/REPO_SETTINGS.md` are applied
- Optional: the Claude cloud environment's setup script runs `npm ci` for this repo's folder, so new cloud sessions start faster (see "Installing dependencies in a cloud agent session" in the README; the `SessionStart` hook installs without it)
- [ ] `autodev.json` is reviewed, and each option is set the way this project wants it (see `docs/AUTODEV.md`)
- [ ] The README's "Using this template" section is replaced with one line saying which template version this repo was made from, with a link to the template, and `docs/examples/setup-project.md`, and `scripts/template/` are deleted
- [ ] CI is green, the site is live on this repo's GitHub Pages URL, and the first Release PR proposes `0.1.0`
