<!-- TODO(template): your project's name and description, and its live site URL. -->

# Agentic Template

A template for building a browser app with AI agents. It comes with Vite + TypeScript on Node, Vitest and Playwright tests, ESLint and Prettier, GitHub Actions CI, GitHub Pages deploys, release-please releases, and an issue-to-PR workflow for AI agents. It is also a learning and portfolio project. See [AGENTS.md](AGENTS.md) (and [CLAUDE.md](CLAUDE.md) for Claude Code) for how work flows.

The app is a minimal sample, built with TypeScript (strict mode) and Vite, with no UI framework.

**Live site:** https://psynapsyx.github.io/agentic-template-vite-ts-pw/

## Prerequisites

- [Node.js](https://nodejs.org/) 20.19+ or 22.12+ (required by Vite 8)
- npm (comes with Node.js)

## Setup

<!-- TODO(template): your repo's clone URL and folder, and the path below. -->

```sh
git clone https://github.com/Psynapsyx/agentic-template-vite-ts-pw.git
cd agentic-template-vite-ts-pw
npm install
npm run dev
```

Then open the URL Vite prints (usually http://localhost:5173/agentic-template-vite-ts-pw/). The app is served under `/agentic-template-vite-ts-pw/` everywhere, to match GitHub Pages.

## Commands

| Command                 | What it does                                                |
| ----------------------- | ----------------------------------------------------------- |
| `npm run dev`           | Start the local dev server with hot reload                  |
| `npm run build`         | Type-check with `tsc`, then build for production to `dist/` |
| `npm run preview`       | Serve the production build locally                          |
| `npm run lint`          | Run ESLint; fails on any error or warning                   |
| `npm run format`        | Format files with Prettier                                  |
| `npm run format:check`  | Check formatting without changing files                     |
| `npm test`              | Run unit tests with Vitest                                  |
| `npm run test:coverage` | Run unit tests with coverage; fails below the threshold     |
| `npm run test:e2e`      | Build, serve and run end-to-end tests with Playwright       |
| `npm run audit`         | Fail on moderate-or-worse vulnerabilities (via `audit-ci`)  |
| `npm run check`         | Run every PR check in CI order; stops at the first failure  |

`npm run check` runs the same checks as CI (including the coverage threshold), in the same order, and stops at the first failure. Run it before opening a PR. Its list in `package.json` must match the steps in `.github/workflows/ci.yml`.

Before the first end-to-end run, install the Playwright browser once with `npx playwright install chromium`. After a run, open the HTML report with `npx playwright show-report`.

### Installing dependencies in a cloud agent session

A fresh cloud session has no `node_modules`. The `SessionStart` hook in `.claude/settings.json` (`.claude/hooks/install-dependencies.mjs`) runs `npm ci` when it is missing, so this works with no setup. To have the install cached so new sessions start faster, also put it in the cloud environment's setup script (an environment setting, so the template doesn't carry it; see [the docs](https://code.claude.com/docs/en/claude-code-on-the-web)). The script runs for every session that uses the environment, from the folder above the repos, so guard it to this repo's folder:

```bash
#!/bin/bash
# Replace with this repo's folder name.
if [ -f agentic-template-vite-ts-pw/package-lock.json ]; then
  (cd agentic-template-vite-ts-pw && npm ci --no-audit --no-fund)
fi
```

### End-to-end tests in a cloud agent session

A cloud agent sandbox (Claude Code on the web) comes with Chromium already installed, but often a different revision from the one this repo's Playwright wants, and it can't download another, so `npm run test:e2e` and `npm run check` fail with `Executable doesn't exist at /opt/pw-browsers/chromium_headless_shell-<revision>`. CI is unaffected. To run the tests anyway, point Playwright at a folder of links to the installed browsers, named for the revisions it asks for. The revision numbers below come from the error message (what Playwright wants: 1255 and 1013) and from `ls /opt/pw-browsers` (what is installed: 1243 and 1011), so use the numbers you see:

```sh
mkdir /tmp/pwb
ln -s /opt/pw-browsers/chromium_headless_shell-1243 /tmp/pwb/chromium_headless_shell-1255   # wanted revision <- installed one
ln -s /opt/pw-browsers/chromium-1243 /tmp/pwb/chromium-1255
ln -s /opt/pw-browsers/ffmpeg-1011 /tmp/pwb/ffmpeg-1013                                      # failure videos need ffmpeg too
PLAYWRIGHT_BROWSERS_PATH=/tmp/pwb npx playwright test --trace off
```

This ran all six tests in a cloud session without changing the repo. If a different Chromium revision behaves differently from CI's, or the links don't work, don't change the tests or the config to get past it: say in the PR's "How it was tested" section that the end-to-end tests ran only in CI.

## Coverage

CI runs `npm run test:coverage` instead of `npm test`. It prints a coverage summary in the log, uploads the HTML report as the `coverage-report` artifact, and fails if lines, functions or statements fall below 90%, or branches below 85%. The thresholds are in `test.coverage.thresholds` in [vite.config.ts](vite.config.ts); raise them as the project grows. `src/main.ts`, the DOM entry point, is excluded because the Playwright tests cover it. Don't use `thresholds.autoUpdate`: it rewrites the config during test runs.

## Continuous integration

Every pull request and every push to `main` runs [.github/workflows/ci.yml](.github/workflows/ci.yml): dependency audit, lint, format check, unit tests with a coverage threshold, build and end-to-end tests. If the end-to-end tests fail, the Playwright HTML report is uploaded as a workflow artifact.

The dependency audit uses [audit-ci](https://github.com/IBM/audit-ci) with [audit-ci.jsonc](audit-ci.jsonc). An accepted advisory is allowlisted only for an exact dependency path, so the same advisory through another package still fails. Every entry must give a reason and link the issue that will remove it.

[Dependabot](.github/dependabot.yml) proposes npm and GitHub Actions updates weekly, each at least 3 days after its release, so a poisoned release is usually pulled before it reaches the project. Security updates arrive at once. [.github/workflows/dependabot-auto-merge.yml](.github/workflows/dependabot-auto-merge.yml) turns on auto-merge for patch and minor updates, so they merge once every required check passes; major updates wait for the owner. The `autoMergeDependabot` option turns this off (see [docs/AUTODEV.md](docs/AUTODEV.md#dependabot-auto-merge)).

When an issue is closed as completed, [.github/workflows/issue-checklist.yml](.github/workflows/issue-checklist.yml) checks every checkbox in its body, under any heading or none: a checkbox means "required". If any are still unticked, it reopens the issue and comments with a list of them, and the board moves the issue to **In review** rather than **Done**. To get past it, tick the boxes and close the issue again, remove items that are no longer needed, or close the issue as "not planned". Write optional items as plain bullets, or put optional checkboxes in a comment on the issue, because comments aren't checked. Checkboxes inside fenced code blocks and HTML comments are ignored. Every issue needs at least one checkbox, or nothing is checked when it closes: when an issue is opened, edited or closed as completed with none, the same workflow posts a nudge comment with an example, updates that one comment on later edits, and deletes it once the issue has a checkbox. The nudge never reopens an issue. The checkbox logic is in [scripts/issue-checklist/](scripts/issue-checklist/). Each check can be turned off with an autodev option, `reopenUntickedIssues` or `nudgeIssuesWithoutCheckboxes` (see [docs/AUTODEV.md](docs/AUTODEV.md#workflow-options)).

`/work-issue` marks an issue an agent has taken with the `agent-working` label, and keeps it on while the issue's PR is open. When a PR is merged or closed, [.github/workflows/agent-lock.yml](.github/workflows/agent-lock.yml) removes the label from the issues the PR is linked to: the ones its body closes, the one in its branch name and the one at the end of its title. It also removes it from an issue when the issue is closed. See "The `agent-working` lock" in [docs/AUTODEV.md](docs/AUTODEV.md). The logic is in [scripts/agent-lock/](scripts/agent-lock/).

## Deployment

[.github/workflows/deploy.yml](.github/workflows/deploy.yml) publishes the site to GitHub Pages. It runs only after CI passes on a push to `main`, and builds the exact commit CI tested. After deploying, it runs the Playwright smoke test against the live URL. It has no manual trigger (see the comment at the top of the file for why); to deploy by hand, re-run a past Deploy run from the Actions tab. Setting `deployOnMerge` to `false` in `autodev.json` turns off the deploy after CI, and re-runs too (see [docs/AUTODEV.md](docs/AUTODEV.md#workflow-options)).

<!-- TODO(template): your repo's path and live site URL. -->

Vite's `base` in [vite.config.ts](vite.config.ts) is `/<package name>/`, here `/agentic-template-vite-ts-pw/`, so asset URLs work under the Pages path. The package name in `package.json` must match the repo name for this to work. To run the end-to-end tests against an already-running site, set `PLAYWRIGHT_BASE_URL`:

```sh
PLAYWRIGHT_BASE_URL=https://psynapsyx.github.io/agentic-template-vite-ts-pw/ npx playwright test e2e/smoke.spec.ts
```

## Releases

<!-- TODO(template): your repo's Releases page. -->

Versions, [CHANGELOG.md](CHANGELOG.md) (created with the first release) and [GitHub Releases](https://github.com/Psynapsyx/agentic-template-vite-ts-pw/releases) are managed by [release-please](https://github.com/googleapis/release-please). Nobody edits the version or the changelog by hand.

1. On every push to `main`, [.github/workflows/release-please.yml](.github/workflows/release-please.yml) reads the commits since the last release. If any of them call for a release, it opens a **Release PR** titled like `chore(main): release 0.2.0`, or updates the one already open. The PR bumps `version` in `package.json` and `package-lock.json`, updates `.template-version` (see [Using this template](#using-this-template)) and adds the new entries to `CHANGELOG.md`.
2. CI runs on the Release PR like on any other PR. It's opened with a GitHub App token for this reason (setup in [docs/REPO_SETTINGS.md](docs/REPO_SETTINGS.md#github-app-for-releases)). In this template repo it also checks that `autodev.json` is at its defaults; if that fails, run `npm run autodev:defaults` and commit the result to the Release PR branch. After the release, a normal PR sets this repo's values back (see [docs/AUTODEV.md](docs/AUTODEV.md#resetting-to-the-defaults)).
3. Nothing is released until the Release PR is merged. Merging it creates a `v<version>` tag (e.g. `v0.2.0`) and publishes a GitHub Release named the same, with the same notes.

<!-- TODO(template): delete this paragraph. It's about the template's own first release. -->

Tags have no package-name prefix (`include-component-in-tag: false` in [release-please-config.json](release-please-config.json)). The first release, `0.1.0`, came out before that setting, so it has two tags on the same commit: the original one from release-please, with the package name as a prefix, and `v0.1.0` added by hand so release-please can find it and the next changelog's compare link works.

Deploys don't wait for releases: the site deploys whenever CI passes on `main`, so the live site can be ahead of the latest release.

### What a commit does to the version

PRs are squash-merged, so the **PR title** is the commit that counts. The squash commit has no body, so mark a breaking change with `!` in the title; a `BREAKING CHANGE:` footer in the PR description is lost.

| PR title                                       | Before 1.0.0              | From 1.0.0                | In the changelog   |
| ---------------------------------------------- | ------------------------- | ------------------------- | ------------------ |
| `fix: ...`                                     | patch (`0.1.0` → `0.1.1`) | patch (`1.2.3` → `1.2.4`) | Bug Fixes          |
| `feat: ...`                                    | minor (`0.1.0` → `0.2.0`) | minor (`1.2.3` → `1.3.0`) | Features           |
| `feat!: ...` or `fix!: ...`                    | minor (`0.1.0` → `0.2.0`) | major (`1.2.3` → `2.0.0`) | ⚠ Breaking Changes |
| `chore:`, `ci:`, `docs:`, `test:`, `refactor:` | none                      | none                      | Not listed         |

Breaking changes only bump the minor version before 1.0.0 (`bump-minor-pre-major` in [release-please-config.json](release-please-config.json)), so the project doesn't jump to `1.0.0` by accident. Commits that don't trigger a release are still part of the next one; they just aren't listed in the changelog.

## Using this template

This repo is a GitHub template for starting a browser app built with AI agents. The app is a minimal sample; the template's real content is its overhead: tooling, CI, release automation, process and docs.

**The template is the source of truth for that overhead.** Improvements to tooling, CI, process or docs are made here first, then copied to the projects made from it. A fix made only in one project is lost to the others.

### What has changed since your project started

`.template-version` in a project holds the template version it was made from. To see what has changed since then, compare it with the template's [CHANGELOG.md](https://github.com/Psynapsyx/agentic-template-vite-ts-pw/blob/main/CHANGELOG.md) and [Releases](https://github.com/Psynapsyx/agentic-template-vite-ts-pw/releases). In the template repo, `.template-version` holds the current version: release-please updates it in every Release PR, through `extra-files` in [release-please-config.json](release-please-config.json).

### Start a new project

Work through these steps in order. The same list is in [docs/examples/setup-project.md](docs/examples/setup-project.md) as an issue body: paste it in as the new repo's first issue, so the setup is tracked and the issue is reopened if it's closed with steps left. If you change the steps, change both.

1. **Create the repo.** On the template's page, click **Use this template > Create a new repository**. Make it public: GitHub Pages and rulesets need a paid plan for private repos.
2. **Open the setup issue.** Create an issue in the new repo with the body of [docs/examples/setup-project.md](docs/examples/setup-project.md).
3. **Reset `autodev.json` to the defaults.** Run `npm run autodev:defaults` and commit the result. The template repo's own `autodev.json` may differ from the defaults on purpose, so a project must not inherit it. An agent doing the setup runs this first, before any other step. The script sets every option to its default in [options.ts](scripts/autodev/options.ts) and prints the ones it changed (see [docs/AUTODEV.md](docs/AUTODEV.md#resetting-to-the-defaults)).
4. **Fill in every placeholder.** Each one holds the template's own value, so the template keeps building and deploying, and is marked `TODO(template)` where the file type allows a comment. Replace each value and remove its marker. `git grep -n "TODO(template)"` finds the marked ones, and [the table below](#placeholders) lists them all.
5. **Reset the release files**, so the project starts with no releases:
   - `package.json`: set `"version"` back to `"0.1.0"`, then run `npm install` so `package-lock.json` matches.
   - `CHANGELOG.md`: delete it. release-please creates a fresh one with the first release.
   - `.release-please-manifest.json`: set it to `{}`. With an empty manifest, the first release uses `initial-version` (`0.1.0`) from `release-please-config.json`.
6. **Keep the template version.** `.template-version` already holds the version the project was made from. Remove it from `extra-files` in `release-please-config.json`, so the project's own releases don't overwrite it, and remove it from the release-please files listed in `AGENTS.md` (step 9 of "How work flows").
7. **Copy the board.** A project board belongs to a user or organisation, not a repo, so "Use this template" doesn't copy it. Open the template's board and use **... > Make a copy**. The copy keeps views, custom fields and configured workflows, but not items, collaborators, repository links or the auto-add workflow. Then:
   - Link the copy to the new repo: in the repo's **Projects** tab, click **Link a project** and pick the copy.
   - If you want new issues added to the board automatically, turn the **Auto-add to project** workflow back on (**... > Workflows**) with a filter like `is:issue,pr is:open` for the new repo.
   - Put the board's URL in the Project section of `CLAUDE.md` (a placeholder in step 3).
   - Check the copy has a **Start date** date field and a **Status** field with "In progress" and "In review", and no items (so no dates carry over). Then create the `BOARD_TOKEN` secret, as in [docs/REPO_SETTINGS.md](docs/REPO_SETTINGS.md#board-token), so the board workflows can edit it. [docs/PROJECT_BOARD.md](docs/PROJECT_BOARD.md) describes every field.
   - Optionally, run **Actions > Backfill start dates** (dry run first) once the repo has closed issues.
8. **Turn on GitHub Pages.** **Settings > Pages > Source: GitHub Actions.**
9. **Create the labels.** Run `scripts/setup-labels.ps1` (see the comments at the top of the script).
10. **Protect `main`.** Import the `Protect main` ruleset from [docs/rulesets/protect-main.json](docs/rulesets/protect-main.json), as described in [docs/REPO_SETTINGS.md](docs/REPO_SETTINGS.md#ruleset-protect-main).
11. **Set up the release App.** Create a GitHub App, or install an existing one on the new repo, and set the `RELEASE_APP_CLIENT_ID` variable and the `RELEASE_APP_PRIVATE_KEY` secret, as described in [docs/REPO_SETTINGS.md](docs/REPO_SETTINGS.md#github-app-for-releases).
12. **Apply the other repo settings.** Everything else in [docs/REPO_SETTINGS.md](docs/REPO_SETTINGS.md) that "Use this template" doesn't copy: pull request merge options, Actions workflow permissions and the `github-pages` environment.
13. **Set up the Claude cloud environment (optional).** The `SessionStart` hook already runs `npm ci` in a session with no `node_modules`, so this isn't needed. It only makes new cloud sessions start faster, by caching the install. In the cloud environment's **Setup script** (an environment setting, so the template doesn't copy it), paste the script from [Installing dependencies in a cloud agent session](#installing-dependencies-in-a-cloud-agent-session), with the new repo's folder name. Any other Claude environment settings can be added to this step.
14. **Review `autodev.json`.** Its options decide how much agents and automation do without you: merging, deploying, skipping plan approval and so on. Check each one is set the way you want for this project, as described in [docs/AUTODEV.md](docs/AUTODEV.md). Add the `agent-ready` label to an issue to let an agent work it.
15. **Replace this section.** In the new project's README, replace "Using this template" with one line saying which template version the project was made from, with a link to the template. Then delete `docs/examples/setup-project.md` and `scripts/template/`, which only check this section.

### Placeholders

| File                                    | What to replace                                                                                           |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `package.json`                          | `name`: your repo's name, which also sets Vite `base` and the test URL (not marked: JSON has no comments) |
| `index.html`                            | The page `<title>` and `h1`                                                                               |
| `e2e/smoke.spec.ts`                     | The title and heading the smoke test expects (they must match `index.html`)                               |
| `README.md`                             | The name and description, live site, clone URL and paths, and the Releases link                           |
| `AGENTS.md`                             | The Project section: what the project is and its owner                                                    |
| `CLAUDE.md`                             | The Project section's board link, and what is specific to Claude Code                                     |
| `LICENSE`                               | The copyright holder and year                                                                             |
| `.github/pull_request_template.md`      | The absolute link to the Definition of Done                                                               |
| `.github/ISSUE_TEMPLATE/task.yml`       | The absolute link to the README in the `Done when` description                                            |
| `.github/ISSUE_TEMPLATE/story.yml`      | The absolute link to the README in the `Acceptance criteria` description                                  |
| `scripts/pr-title/conventionalTitle.ts` | `RULES_URL`, the absolute link to the commit rules                                                        |
| `scripts/setup-labels.ps1`              | The default `-Repo`                                                                                       |
| `docs/REPO_SETTINGS.md`                 | The example GitHub App name                                                                               |

[scripts/template/templateDocs.test.ts](scripts/template/templateDocs.test.ts) fails if a file with a `TODO(template)` marker is missing from this table, or if the table lists a file that doesn't exist.

## License

See [LICENSE](LICENSE).
