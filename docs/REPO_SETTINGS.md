# Repository settings

Some of the rules this project relies on live in GitHub's repository settings, not in files. A repo
made from this one as a template (#77) does **not** copy them, so they're written down here to be
repeated by hand.

Current as of #98. If you change a setting on GitHub, update this file in the same PR.

## Ruleset: Protect main

This ruleset enforces the "never push to `main`" and "CI must pass" rules from `AGENTS.md`. Agents
push with the owner's credentials, so without it nothing would stop a mistaken direct push.

The exported ruleset is in [`rulesets/protect-main.json`](rulesets/protect-main.json).

### Import it (quickest)

1. **Settings > Rules > Rulesets > New ruleset > Import a ruleset.**
2. Choose `docs/rulesets/protect-main.json` and click **Create**.
3. Open a PR and check that both required checks show as "Required".

Or with the GitHub CLI, from the repo root (replace `OWNER/REPO`):

```sh
gh api -X POST repos/OWNER/REPO/rulesets --input docs/rulesets/protect-main.json
```

To update an existing ruleset, use `-X PUT repos/OWNER/REPO/rulesets/<ruleset id>` instead. You can
find the id with `gh api repos/OWNER/REPO/rulesets`.

### Create it by hand

**Settings > Rules > Rulesets > New ruleset > New branch ruleset**, then:

| Setting                                                       | Value                                                  |
| ------------------------------------------------------------- | ------------------------------------------------------ |
| Ruleset name                                                  | `Protect main`                                         |
| Enforcement status                                            | Active                                                 |
| Bypass list                                                   | Empty (nobody, including admins)                       |
| Target branches                                               | **Add target > Include default branch**                |
| Restrict deletions                                            | On                                                     |
| Require a pull request before merging                         | On                                                     |
| ↳ Required approvals                                          | **0**                                                  |
| ↳ Dismiss stale approvals / code owners / last-push / threads | Off                                                    |
| ↳ Allowed merge methods                                       | **Squash** only                                        |
| Require status checks to pass                                 | On                                                     |
| ↳ Require branches to be up to date before merging            | **Off**                                                |
| ↳ Status checks (source: GitHub Actions)                      | `Lint, test and build` and `Conventional Commit title` |
| Block force pushes                                            | On                                                     |
| Everything else                                               | Off                                                    |

To add a status check, type its name in **Add checks** and pick the GitHub Actions entry. A check only
shows in the list once it has run at least once in the repo, so open a PR first if it's missing.

### Why these values

- **0 required approvals.** Agents open PRs with the owner's account, and GitHub doesn't let you
  approve your own PR, so requiring 1 approval would block every merge. Review still happens; GitHub
  just doesn't count it.
- **Squash only.** This matches the repo's merge setting (below). The PR title becomes the commit on
  `main`, which is why the PR title check exists.
- **Branches don't need to be up to date.** With this on, every open PR has to pull in `main` and run
  CI again after each merge, even if it touches unrelated files. That catches two PRs that pass on
  their own but break once combined. Here PRs merge one at a time and CI runs again on every push to
  `main`, so the extra cost isn't worth it. To turn it on, set
  `strict_required_status_checks_policy` to `true` in the JSON.
- **Required checks are pinned to GitHub Actions** (`integration_id` 15368), so a status posted by
  some other app with the same name can't satisfy them.
- **No bypass list.** Even the owner goes through a PR. A direct push is rejected with
  `GH013: Repository rule violations found for refs/heads/main`.

### Keep check names in sync

A required check matches on the job's `name:`, not the workflow file name:

| Check                       | Defined in                       |
| --------------------------- | -------------------------------- |
| `Lint, test and build`      | `.github/workflows/ci.yml`       |
| `Conventional Commit title` | `.github/workflows/pr-title.yml` |

If you rename one of these jobs, update the ruleset in the same PR. Otherwise the old check is
"expected" forever and no PR can merge.

## GitHub App for releases

[`.github/workflows/release-please.yml`](../.github/workflows/release-please.yml) opens and updates
the Release PR (see "Releases" in the README) with a token from a GitHub App, not the default
`GITHUB_TOKEN`. GitHub doesn't trigger other workflows from a PR opened with `GITHUB_TOKEN`, so CI and
the PR title check would never run on the Release PR, and the ruleset would block merging it.

An App token gets around this, and unlike a personal access token it isn't tied to one person's
account and doesn't expire. Running CI by hand on the Release PR doesn't work either: the bot rewrites
the release branch after every merge to `main`, so a manual run soon goes stale.

### Create the App

1. **Your profile picture > Settings > Developer settings > GitHub Apps > New GitHub App.**
2. Fill in the form:

   <!-- TODO(template): an App name for your repo. -->

   | Setting                   | Value                                                             |
   | ------------------------- | ----------------------------------------------------------------- |
   | GitHub App name           | Any unique name, e.g. `agentic-template-vite-ts-pw-releases`      |
   | Homepage URL              | The repo URL                                                      |
   | Webhook > Active          | **Off** (the App is only used to make tokens)                     |
   | Repository permissions    | **Contents**, **Pull requests** and **Workflows**: Read and write |
   | Everything else           | No access (Metadata: Read-only is added automatically)            |
   | Where can it be installed | **Only on this account**                                          |

3. Click **Create GitHub App**. On the App's **General** page, copy the **Client ID**, then under
   **Private keys** click **Generate a private key**. A `.pem` file downloads.
4. **Install App** (left sidebar) > **Install** > **Only select repositories** > pick this repo only.

The [Dependabot auto-merge](AUTODEV.md#dependabot-auto-merge) workflow uses the same App to turn on
auto-merge. Its merges then start the `push` workflows on `main`, which a merge made with
`GITHUB_TOKEN` wouldn't. **Workflows** is only needed for that: a GitHub Actions update changes files
in `.github/workflows/`, and an App can't merge that without it. Release Please doesn't ask for it.

**Adding Workflows to an App you already made:** on the App's page, **Permissions & events >
Repository permissions > Workflows: Read and write > Save changes**. Then, as the owner of the
account the App is installed on, accept the new permission: **Settings > Applications > Installed
GitHub Apps >** the App **> Configure**, and click **Review request** in the banner. Until then, the
auto-merge workflow fails to get a token and Dependabot PRs wait for the owner.

### Give the workflows the App's details

In the repo, under **Settings > Secrets and variables > Actions**:

| Kind     | Name                      | Value                                                        |
| -------- | ------------------------- | ------------------------------------------------------------ |
| Variable | `RELEASE_APP_CLIENT_ID`   | The App's Client ID (starts with `Iv`)                       |
| Secret   | `RELEASE_APP_PRIVATE_KEY` | The whole contents of the `.pem` file, header lines included |

Or with the GitHub CLI, from the repo root:

```sh
gh variable set RELEASE_APP_CLIENT_ID --body "<client id>"
gh secret set RELEASE_APP_PRIVATE_KEY < path/to/private-key.pem
```

Then add the same two values as Dependabot secrets (next section), and delete the downloaded `.pem`
file. If the key leaks, delete it on the App's page and generate a
new one. Until both values are set, the Release Please workflow fails on every push to `main`. Nothing
else is affected.

To check the setup, run **Actions > Release Please > Run workflow**. It should pass. If there's a
`feat:` or `fix:` commit since the last release, it opens or updates the Release PR, and CI and the
PR title check should start on that PR on their own.

### Dependabot secrets

The [Dependabot auto-merge](AUTODEV.md#dependabot-auto-merge) workflow runs when Dependabot opens or
updates a PR, and GitHub gives those runs only **Dependabot** secrets: not Actions secrets, and not
Actions variables. So it needs its own copy of the App's details. Under **Settings > Secrets and
variables > Dependabot > New repository secret**, add:

| Name                      | Value                                                        |
| ------------------------- | ------------------------------------------------------------ |
| `RELEASE_APP_CLIENT_ID`   | The App's Client ID (starts with `Iv`)                       |
| `RELEASE_APP_PRIVATE_KEY` | The whole contents of the `.pem` file, header lines included |

Or with the GitHub CLI, from the repo root:

```sh
gh secret set RELEASE_APP_CLIENT_ID --app dependabot --body "<client id>"
gh secret set RELEASE_APP_PRIVATE_KEY --app dependabot < path/to/private-key.pem
```

The client ID isn't secret, but Dependabot runs can't read variables, so it's a secret here. If you
generate a new private key, update it in both places. Until both are set, the auto-merge workflow
fails to get a token, and Dependabot PRs wait for the owner.

## Board token

Three workflows edit the project board: [`board-status.yml`](../.github/workflows/board-status.yml) (Status and Start date), [`start-date.yml`](../.github/workflows/start-date.yml) (Start date on a branch's first push) and the manual [`backfill-start-dates.yml`](../.github/workflows/backfill-start-dates.yml). See [Board status workflow](AUTODEV.md#board-status-workflow) and [the board doc](PROJECT_BOARD.md). `GITHUB_TOKEN` can't edit a project, so they read a `BOARD_TOKEN` secret.

1. **Your profile picture > Settings > Developer settings > Personal access tokens > Tokens (classic) > Generate new token (classic).**
2. Name it (e.g. `board-status`), set the shortest expiry you're happy to renew, and tick the **`project`** and **`repo`** scopes. Nothing else.
3. Copy the token, then add it as a repository secret named `BOARD_TOKEN`, under **Settings > Secrets and variables > Actions**, or with the GitHub CLI:

   ```sh
   gh secret set BOARD_TOKEN
   ```

4. To check it, add the `agent-working` label to a test issue on the board. It should move to "In progress" and get a Start date, and the **Board status** run should pass.

**Renewal.** When the token expires, the workflows fail on their next run (a missing secret only warns). Generate a new token and set the secret again. Put the expiry date in your calendar.

**What it can reach.** A classic token with `project` can read and write every project the owner has, and `repo` reaches every repo the owner can. The workflows only use it for this board, but anything with the secret could do more. Keep it to this one use. Board edits made with it show as the owner, not as a bot.

**Why a classic token.** Checked 2026-12-17: GitHub's docs and its own agentic-workflows guide ([gh-aw: Authentication (Projects)](https://github.github.com/gh-aw/reference/auth-projects/)) offer fine-grained tokens and GitHub Apps only for organization projects, with a classic token for a user-owned board. So the release GitHub App above doesn't help here either. If the board belongs to an organization, use a fine-grained token with **Organization permissions: Projects: Read and write**, or a GitHub App with that permission and `actions/create-github-app-token` in the workflows.

**Safety.** The repo is public, so anyone can open an issue, comment, or push a branch to a fork, and the workflows run with the owner's token:

- They only run on this repo's own events. A fork's pushes and PRs get no secrets, and the PR path ignores them.
- Their `permissions:` is `contents: read`. The token is used only through `github-token:` for the board calls.
- Issue titles, bodies, comments and branch names are data. They're read from the event payload in `github-script`, never put into a shell command or a `run:` line, and the only values taken from them are an issue number and a branch's `<type>/<number>-<slug>` shape.
- A label or push made by another workflow with `GITHUB_TOKEN` doesn't start these workflows (GitHub stops workflows from starting each other). Use a person's or an App's token for that, or accept it.

Until the secret is set, the board workflows warn that it isn't and change nothing. Nothing else is affected.

## Other settings

**Settings > General > Pull Requests**

| Setting                                       | Value                                                   |
| --------------------------------------------- | ------------------------------------------------------- |
| Allow merge commits                           | Off                                                     |
| Allow squash merging                          | On, with **Default commit message: Pull request title** |
| Allow rebase merging                          | Off                                                     |
| Automatically delete head branches            | On                                                      |
| Allow auto-merge                              | **On**                                                  |
| Always suggest updating pull request branches | On                                                      |

**Why "Always suggest updating" is on:** by default GitHub only shows a PR's **Update branch**
button when branches must be up to date before merging. The `Protect main` ruleset turns that off
(see "Why these values" above), so without this setting the button is hidden. **Update branch** is
how a stale PR gets the latest `main`. That includes the Release PR, which release-please only
rebuilds when a merge changes the changelog (a `ci:` or `docs:` commit doesn't).

**Why "Allow auto-merge" is on:** the [Dependabot auto-merge](AUTODEV.md#dependabot-auto-merge)
workflow turns on auto-merge for Dependabot's patch and minor updates, and GitHub refuses unless the
repo allows it. It only lets a PR merge once every required check has passed; it doesn't bypass the
ruleset. To turn it on: **Settings > General > Pull Requests > Allow auto-merge**, tick the box (it
saves on its own). Check with `gh api repos/OWNER/REPO --jq .allow_auto_merge`, which should print
`true`.

**Settings > Advanced Security > Dependabot**

| Setting                     | Value  |
| --------------------------- | ------ |
| Dependabot alerts           | **On** |
| Dependabot security updates | **On** |

Security updates are PRs Dependabot opens as soon as an advisory is published for a dependency,
whatever the version updates in `.github/dependabot.yml` say. The 3-day cooldown doesn't apply to
them, so known security holes are fixed fast (see
[Dependabot auto-merge](AUTODEV.md#dependabot-auto-merge)). To turn them on: **Settings > Advanced
Security**, under **Dependabot**, click **Enable** next to **Dependabot alerts**, then next to
**Dependabot security updates**. Check with `gh api repos/OWNER/REPO/automated-security-fixes`, which
should print `"enabled":true`.

**Settings > Advanced Security** (checked as on in #39)

| Setting                           | Value                                                     |
| --------------------------------- | --------------------------------------------------------- |
| Secret scanning                   | **On**                                                    |
| ↳ Push protection                 | **On**: a push containing an API key or token is rejected |
| Code scanning                     | Advanced setup: no setting, it's the committed workflow   |
| Dependabot alerts (section above) | **On**                                                    |

Secret scanning and push protection are what enforce "never commit secrets" in `AGENTS.md`. Turn them on
under **Settings > Advanced Security**, or check with
`gh api repos/OWNER/REPO --jq .security_and_analysis`, where `secret_scanning` and
`secret_scanning_push_protection` should say `"enabled"`.

**CodeQL** is [`.github/workflows/codeql.yml`](../.github/workflows/codeql.yml). It scans
`javascript-typescript` and `actions` on every PR, every push to `main` and weekly, so repos made from
the template get it with no setting to change. Leave **Code scanning > Default setup** off: GitHub
refuses to run both. Its results show as `Analyze (javascript-typescript)` and `Analyze (actions)`
checks on a PR, and under **Security > Code scanning**. Alerts the scan finds are fixed in their own
issue.

CodeQL is **not** a required check in the `Protect main` ruleset yet. Once it has been stable for a few
PRs, add `Analyze (javascript-typescript)` and `Analyze (actions)` (source: GitHub Actions) to the
ruleset and `docs/rulesets/protect-main.json` in one PR.

**Settings > Actions > General > Workflow permissions**

- **Read repository contents and packages permissions** (the default `GITHUB_TOKEN` is read-only;
  workflows ask for more in their own `permissions:` block).
- **Allow GitHub Actions to create and approve pull requests**: off.

**Settings > Pages**

- **Source: GitHub Actions** (deployed by `.github/workflows/deploy.yml`).
- The `github-pages` environment (**Settings > Environments**) only allows deployments from `main`.
