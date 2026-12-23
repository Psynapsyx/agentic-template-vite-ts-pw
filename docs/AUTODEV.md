# Autodev options

Autodev options are on/off switches in [`autodev.json`](../autodev.json) for how much agents and automation do without the owner. Turning more on makes development faster. Turning them off puts the owner back in the loop.

This page covers:

- [How options are named](#how-options-are-named)
- [The options](#the-options)
- [Agent behaviour options](#agent-behaviour-options)
- [Merge options](#merge-options)
- [Workflow options](#workflow-options)
- [Changing an option](#changing-an-option)
- [Resetting to the defaults](#resetting-to-the-defaults)
- [What enforces an option](#what-enforces-an-option)
- [Reading an option in a workflow](#reading-an-option-in-a-workflow)
- [The hook](#the-hook)
- [The trust gate](#the-trust-gate)
- [Adding an option](#adding-an-option)

## How options are named

Every option is named so that **`true` means "more automatic"**: `agentMergesPrs`, not `ownerMergesPrs`. So `false` always means "the owner stays in the loop", and you can read the file top to bottom without thinking about which way each switch points.

Things that already happen on their own default to `true`, so adding the option changes nothing until you turn it off. New loosenings of the guardrails default to `false`, so they don't happen until you turn them on.

A **numeric option** (a whole number in a range, such as `issueChangeFreedom`) follows the same rule: a higher number is always looser. Its row in `options.ts` has `min` and `max`, and the schema says `"type": "integer"` with the same range.

## The options

The options are added by follow-up issues, one group at a time. **An option exists only once it's in [scripts/autodev/options.ts](../scripts/autodev/options.ts).** Until then, the rule in [AGENTS.md](../AGENTS.md) applies, and `autodev.json` rejects the key. The [agent behaviour options](#agent-behaviour-options), the [merge options](#merge-options) and the [workflow options](#workflow-options) all exist.

| Option                                                   | Key                            | Default | Enforced by  | Added in                       |
| -------------------------------------------------------- | ------------------------------ | ------- | ------------ | ------------------------------ |
| Agent squash-merges PRs                                  | `agentMergesPrs`               | `false` | hook         | merge options                  |
| Agent merges the Release PR                              | `agentMergesReleasePr`         | `false` | hook         | merge options                  |
| Reopen issues closed with unticked checkboxes            | `reopenUntickedIssues`         | `true`  | workflow     | workflow switches              |
| Nudge issues that have no checkboxes                     | `nudgeIssuesWithoutCheckboxes` | `true`  | workflow     | workflow switches              |
| Deploy to Pages after merges to `main`                   | `deployOnMerge`                | `true`  | workflow     | workflow switches              |
| Auto-merge Dependabot patch and minor updates            | `autoMergeDependabot`          | `true`  | workflow     | Dependabot auto-merge          |
| Agent ticks issue checkboxes                             | `agentTicksCheckboxes`         | `true`  | instructions | agent behaviour in /work-issue |
| Move issues on the board                                 | `agentMovesBoardStatus`        | `true`  | workflow     | board status workflow          |
| Skip plan approval in `/work-issue`                      | `skipPlanApproval`             | `true`  | instructions | agent behaviour in /work-issue |
| Agent creates issues                                     | `agentCreatesIssues`           | `true`  | instructions | agent behaviour in /work-issue |
| Agent fixes its own PR's CI failures and review comments | `agentFixesOwnPrs`             | `true`  | instructions | agent behaviour in /work-issue |
| More than one agent works at a time                      | `parallelAgents`               | `false` | instructions | agent behaviour in /work-issue |
| How much an agent may change an issue's scope            | `issueChangeFreedom`           | `3`     | instructions | #160                           |

The [trust gate](#the-trust-gate) isn't in this table on purpose: it's always on, not an option.

## Agent behaviour options

These options change how agents work an issue. **They're enforced by instructions only:** [.claude/commands/work-issue.md](../.claude/commands/work-issue.md), [AGENTS.md](../AGENTS.md) and the [PR template](../.github/pull_request_template.md) tell agents what to do when each option is on and when it's off. No hook or workflow checks them, so they rely on the agent following its instructions (see [What enforces an option](#what-enforces-an-option)).

Only `agent-ready` issues can be worked at all, so skipping plan approval or letting agents file issues never reaches work the owner hasn't approved.

| Option                 | Default | When it's `true`                                                                                             | When it's `false`                                                                                   |
| ---------------------- | ------- | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| `agentTicksCheckboxes` | `true`  | Agents tick issue checkboxes they've verified, in any type of issue, and list how each was checked in the PR | Agents leave boxes alone, and list in the PR the items they believe are done, for the owner to tick |
| `skipPlanApproval`     | `true`  | `/work-issue` goes straight from the issue to a PR, with its plan in the PR description                      | `/work-issue` proposes a plan and waits for approval                                                |
| `agentCreatesIssues`   | `true`  | Agents file follow-up issues themselves, labelled `agent-created`, and add them to the board                 | Agents draft the issue text for the owner to file                                                   |
| `agentFixesOwnPrs`     | `true`  | Agents fix their own PR's failed checks and answer its review comments without asking first                  | Agents report failures and comments, propose fixes, and wait for approval before pushing            |
| `parallelAgents`       | `false` | More than one agent may work on different issues at once, each in its own git worktree                       | `/work-issue` refuses to start while another issue has `agent-working` (kept until its PR closes)   |

The details are in [/work-issue](../.claude/commands/work-issue.md) and in "Creating issues", "Ticking checkboxes" and "Fixing your own PR" in [AGENTS.md](../AGENTS.md). Some rules hold whatever the options say:

- **Fixing a PR:** an agent never force-pushes, never changes a PR's scope to make a check pass, and never weakens or skips a test or check. It stops and asks after 3 failed attempts at the same check.
- **Creating issues:** an agent never adds `agent-ready` to an issue it files, so the owner still decides whether it gets worked.
- **Ticking checkboxes:** an agent never removes a checkbox, turns it into a plain bullet or moves it to a comment to make a checklist pass, even when `agentTicksCheckboxes` is `true`. On an issue the issue-checklist workflow reopened, `/work-issue` works only the unticked items, and hands items only the owner can do back to the owner.

### `issueChangeFreedom`: changing an issue's scope

A number from 0 to 5, and the only numeric option so far. It sets how much an agent may change an issue's scope or direction, before or after starting, without filing a follow-up issue. Each level includes the ones below it. The default, 3, is looser than the old rule (a follow-up issue for any change), which is level 0.

| Level | Name    | Without a follow-up issue, an agent may                                                  | Follow-up issue still needed for                            |
| ----- | ------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| 0     | Frozen  | Nothing                                                                                  | Any change to scope or direction                            |
| 1     | Clarify | Reword unclear text, fix typos, add notes                                                | Anything that changes what is delivered                     |
| 2     | Adjust  | Small tweaks to how a criterion is met                                                   | New or dropped criteria, direction changes                  |
| 3     | Reshape | Add, drop or change a few closely related criteria, and make small direction changes     | A separate feature, a different area, about double the work |
| 4     | Broaden | Also take on adjacent work that is naturally part of the same change                     | Clearly separate work                                       |
| 5     | Free    | Redefine scope as needed if the PR stays reviewable and the issue's goal is still served | Work that can't ship in this PR                             |

Instructions only, like the other agent behaviour options. At every level a change is recorded: a comment on the issue (level 2 and up), an edited issue body (level 3 and up), and a "Scope changes" section in the PR. The owner's words in the issue win, unexpected user-facing changes are still blocking questions, and a PR still closes one issue. Never remove a checkbox to pass the checklist.

The reset to defaults (`npm run autodev:defaults`, and the Release PR check) treats it like any option: a value other than 3 is reported and reset.

### Open questions under `skipPlanApproval`

Most issues are clear enough to implement. When one isn't, the agent sorts each question before starting:

- **Blocking:** the answer changes the design, an acceptance criterion or the user-facing behaviour. The agent posts its questions as an issue comment, adds `needs-human`, and stops without opening a PR.
- **Non-blocking:** the answer affects details such as naming, wording or one edge case. The agent implements with its best assumption and opens the PR **as a draft**, with an "Open questions" section and the `needs-human` label.

**Marking a draft ready:** only once every open question is answered and the code follows the answers. The answers are recorded under their questions in the PR, `needs-human` is removed, and the PR is marked ready. GitHub won't merge a draft until then, including through `agentMergesPrs`.

### The `agent-working` lock

The `agent-working` label ("An agent has this issue") marks an issue an agent has taken: one it's working on, or whose PR is open. `/work-issue` adds it when it starts, and the lock lasts until the issue's PR is merged or closed, whatever `parallelAgents` says:

- **After opening a PR,** `/work-issue` keeps the lock. The agent isn't around when the owner merges, so the [agent-lock workflow](../.github/workflows/agent-lock.yml) removes the label when the PR closes, merged or not. It unlocks the issues the PR's body closes ("Closes #12"), the issue in its branch name (`feat/12-search-box`) and the issue at the end of its title (`... (#12)`). Other mentions, like "Follow-up: #13", don't unlock anything. PRs from forks never unlock anything. The logic is in [scripts/agent-lock/](../scripts/agent-lock/).
- **When an issue closes,** the same workflow removes its lock. So an issue the issue-checklist workflow reopens is already unlocked, and `/work-issue` can pick it up again as earlier work.
- **When `/work-issue` stops without a PR,** it removes the lock itself: after posting blocking questions, after finding nothing left for an agent to do or only items for the owner, or on giving up.

The "In progress" board column can't be the lock. Issues stay there legitimately while they wait on a follow-up issue, which would stop that follow-up from ever starting.

- **`parallelAgents` is `false`:** `/work-issue` refuses to start while another issue has `agent-working`, and names that issue. Because the lock lasts until the PR closes, no agent starts new work until the last PR has been merged or closed, so the next agent always branches from a `main` that has the previous PR's changes. An issue in "In progress" without the label never blocks.
- **`parallelAgents` is `true`:** other issues aren't blocked. The lock only stops a second agent from starting on the same issue while its PR is open. Each agent works in its own git worktree. It rebases its branch on `main` before pushing it for the first time; after that it merges `main` in before marking the PR ready, because rebasing a pushed branch would need a force-push.
- **Either way:** an agent never starts on an issue that already has `agent-working`.
- **Stale locks:** a lock whose issue hasn't changed for 24 hours, whose branch has had no commits in that time, and that has no open PR, is flagged to the owner. A PR waiting for review counts as activity. If the workflow fails to remove a lock, this check flags it once the PR is closed and 24 hours have passed. An agent never removes another issue's lock itself; the owner removes it.

## Merge options

These two options decide whether agents may merge. **The [hook](#the-hook) enforces both**, for `gh pr merge` and for `gh api` calls to a PR's merge endpoint (`repos/OWNER/REPO/pulls/N/merge`). Both default to `false`.

They're needed because GitHub doesn't stop an agent merging. The [ruleset](REPO_SETTINGS.md) requires passing checks, not a review (the owner can't approve their own PR), and agents use the owner's `gh` login. Without these options, only an instruction in [AGENTS.md](../AGENTS.md) held agents back.

- **`agentMergesPrs`:** whether an agent may squash-merge a PR.
- **`agentMergesReleasePr`:** whether an agent may also merge release-please's Release PR. Merging it publishes a version, a tag and a GitHub release, a bigger step than merging a normal PR, so it has its own switch.

### How they combine

| `agentMergesPrs` | `agentMergesReleasePr` | A normal PR                     | The Release PR                  |
| ---------------- | ---------------------- | ------------------------------- | ------------------------------- |
| `false`          | `false`                | Blocked: the owner merges       | Blocked: the owner releases     |
| `false`          | `true`                 | Blocked: the owner merges       | Blocked: needs both options     |
| `true`           | `false`                | Allowed, if the conditions hold | Blocked: the owner releases     |
| `true`           | `true`                 | Allowed, if the conditions hold | Allowed, if the conditions hold |

`agentMergesReleasePr` only adds to `agentMergesPrs`: on its own it allows nothing.

### The conditions

With `agentMergesPrs` on, the hook looks the PR up with `gh` before letting a merge run, and allows it only if:

- it's a squash merge: `gh pr merge --squash` (or `-s`), or `-f merge_method=squash` with `gh api`
- it doesn't use `--admin`, which bypasses the branch rules, or `--auto`, which merges later without the hook checking the PR again
- it names the PR's latest commit, the one the hook checked: `--match-head-commit <SHA>` with `gh pr merge`, or `-f sha=<SHA>` with `gh api`, using the full SHA. GitHub then refuses the merge if a commit is pushed between the hook's check and the merge.
- the PR isn't a draft. A draft has open questions for the owner (see [Open questions under `skipPlanApproval`](#open-questions-under-skipplanapproval)).
- every check the base branch's rules require has passed on the PR's latest commit. The hook reads the required check names from the rules (`gh api repos/{owner}/{repo}/rules/branches/<base>`), not from the checks that have reported, because right after a push a required check may not have started yet. A required check that hasn't reported, is still running, failed, was cancelled or skipped doesn't count. If the hook can't read the rules, or they require no checks, it blocks the merge.
- for a normal PR: it closes an issue with the `agent-ready` label, with `Closes #N` or another of GitHub's closing keywords. So an agent can only merge work the owner approved ([the trust gate](#the-trust-gate)).

The Release PR closes no issue, so the last condition doesn't apply to it. The hook recognises it by its `autorelease: pending` label or its `release-please--` head branch, after looking up the PR the merge command names. A command that names no PR merges the current branch's PR, so the hook looks that one up.

If the hook can't look the PR up (`gh` fails or times out), it blocks the merge. A block message lists every condition that isn't met. GraphQL merge mutations (`mergePullRequest`, `enablePullRequestAutoMerge`, `enqueuePullRequest`) and `gh api --input` are always blocked, because they name the PR or the merge method in a way the hook can't check; use `gh pr merge`.

**With `agentMergesPrs` on, `/work-issue` merges its own PR** once nothing is blocking it: the conditions above hold, neither the PR nor the issue has `needs-human`, and no review requests changes or has a comment left unanswered. If something is blocking it, the agent leaves the PR open and tells the owner what. It never merges the Release PR itself: `agentMergesReleasePr` only lets an agent merge it when asked to. The rule against editing or closing the Release PR, in [AGENTS.md](../AGENTS.md), holds whatever the options say. Its one exception is committing the `npm run autodev:defaults` result to the Release PR branch.

The hook's [limits](#limits) apply here too: an agent could still merge through `curl`, a script or another tool, and agents that don't run Claude Code's hooks aren't checked. The hook checks the PR just before the command runs, so a push in the second between the check and the merge isn't caught. A separate agent identity without merge rights would close these gaps, as it would for the trust gate.

The logic is in [scripts/autodev/merge.ts](../scripts/autodev/merge.ts).

## Workflow options

These five options turn off automation that runs on its own. **Workflows enforce them:** each workflow has an `options` job that [reads its options](#reading-an-option-in-a-workflow), and each gated job is skipped when its option is `false`. All five default to `true`. The first three keep the behaviour the template had before they existed; [Dependabot auto-merge](#dependabot-auto-merge) and the [board status workflow](#board-status-workflow) are new.

| Option                         | Workflow and job                                                                                        | When it's `false`                                                         |
| ------------------------------ | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `reopenUntickedIssues`         | [issue-checklist.yml](../.github/workflows/issue-checklist.yml): "Reopen if checkboxes are unticked"    | Issues closed as completed stay closed, even with unticked checkboxes     |
| `nudgeIssuesWithoutCheckboxes` | [issue-checklist.yml](../.github/workflows/issue-checklist.yml): "Nudge if there are no checkboxes"     | No nudge comment is posted, updated or deleted                            |
| `deployOnMerge`                | [deploy.yml](../.github/workflows/deploy.yml): the build, deploy and smoke test after CI passes on main | Nothing deploys after a merge, and re-running a past Deploy run skips too |
| `autoMergeDependabot`          | [dependabot-auto-merge.yml](../.github/workflows/dependabot-auto-merge.yml): "Turn on auto-merge"       | Every Dependabot PR waits for the owner to merge it                       |
| `agentMovesBoardStatus`        | [board-status.yml](../.github/workflows/board-status.yml): "Move the board card"                        | No issue is moved on the board; the owner moves them                      |

- **Where they're read from.** The issue-checklist workflow reads its options from the default branch, and so does the Dependabot auto-merge workflow. The deploy workflow reads `deployOnMerge` from the commit being deployed, the one CI tested, so the deploy and the setting always come from the same commit. None of them ever reads a PR's head (see [Reading an option in a workflow](#reading-an-option-in-a-workflow)).
- **The log says why.** The `options` job logs each option's value. When one skips a job, it adds a notice that names the option, for example `deployOnMerge is false in autodev.json: skipping the deploy.`, which shows in the run's summary. The skipped job itself shows as skipped.
- **Nudges already posted are left alone.** With `nudgeIssuesWithoutCheckboxes` off, the nudge job doesn't run at all, so it doesn't update or delete the nudge comments it posted before. Delete them by hand if you don't want them.
- **Deploy has no manual trigger.** It runs only after CI passes on `main`, because a `workflow_dispatch` run could write the default branch's cache while running a commit's code, which CodeQL reports as cache poisoning. To deploy by hand, re-run a past Deploy run from the Actions tab. A re-run reads `deployOnMerge` again from the commit it deploys, so with `deployOnMerge` set to `false` it skips too.
- GitHub's own board workflows ("Item closed", "Item reopened") aren't covered. They're set on the board, not in this repo.

The logic is in [scripts/autodev/gate.ts](../scripts/autodev/gate.ts), and its entry point is [scripts/autodev/gate-jobs.ts](../scripts/autodev/gate-jobs.ts).

### Board status workflow

[board-status.yml](../.github/workflows/board-status.yml) moves issues on the project board, so no agent needs `gh project`. Its GraphQL calls are blocked in cloud agent sessions, and a workflow isn't blocked.

- **"In progress"** when an issue gets the `agent-working` label. It also gets today's **Start date**, unless it has one. [start-date.yml](../.github/workflows/start-date.yml) does the same on the first push of a branch named `<type>/<issue>-<slug>`, so work a person starts by hand is covered. Neither ever overwrites a date, and no option turns them off.
- **"In review"** when a PR that closes an issue is opened, reopened or marked ready. It finds the issues the way the [agent-lock workflow](../.github/workflows/agent-lock.yml) does: the ones the PR's body closes, the one in its branch name and the one at the end of its title.
- **"Done"** is still GitHub's own board workflow, when the PR is merged.
- **The board** is the one linked as "Board:" in [CLAUDE.md](../CLAUDE.md), read from the default branch.
- **It needs a token.** `GITHUB_TOKEN` can't edit a project, so the workflow uses a `BOARD_TOKEN` secret: a classic personal access token with the `project` and `repo` scopes, which GitHub recommends for a user-owned board. The release GitHub App doesn't fit: GitHub documents App tokens for organization projects only. See [Board token](REPO_SETTINGS.md#board-token). Without the secret the run warns and moves nothing.
- **Fork PRs never move anything.** The workflow ignores PRs from forks, which get no secrets.
- **`/work-issue` still tries `gh project`** as a fallback. Moving a card twice is harmless, and when its GraphQL call is blocked, the agent skips the move and carries on, since the workflow does it.

### Dependabot auto-merge

With `autoMergeDependabot` on, [dependabot-auto-merge.yml](../.github/workflows/dependabot-auto-merge.yml) turns on GitHub's auto-merge (squash) for Dependabot's **patch and minor** updates, as soon as Dependabot opens the PR. GitHub then merges it once every check the [ruleset](REPO_SETTINGS.md) requires has passed, including the dependency audit in `Lint, test and build`. A PR that fails a check stays open for the owner.

- **Major updates are left for the owner.** The workflow finds the update type with [`dependabot/fetch-metadata`](https://github.com/dependabot/fetch-metadata). A grouped PR counts as its biggest update, so a group with one major update in it wouldn't be auto-merged.
- **Majors get their own PRs; groups only hold patch and minor updates.** Every group in [dependabot.yml](../.github/dependabot.yml) sets `update-types: [minor, patch]`, so Dependabot opens each major update as its own PR, for the owner, and one pending major never holds back a group's patch and minor updates. A major update in the `lint-tooling` group may need the packages it's tied to (such as `eslint` and `@eslint/js`) moved by hand in the same PR.
- **It merges with the release GitHub App's token**, not `GITHUB_TOKEN`. A merge made with `GITHUB_TOKEN` doesn't start the `push` workflows on `main` (CI, Release Please, Deploy), so the update would never be tested on `main` or deployed. The App also needs Workflows: Read and write, to merge GitHub Actions updates, which change files in `.github/workflows/` (see [GitHub App for releases](REPO_SETTINGS.md#github-app-for-releases)).
- **No release on its own.** Dependabot's PR titles start with `chore` (npm) or `ci` (GitHub Actions), so an auto-merged update isn't listed in the changelog and doesn't bump the version.
- **Only Dependabot's own PRs.** The workflow checks the PR's author is `dependabot[bot]`, that Dependabot triggered the run, and that the PR's branch is in this repo. It never checks out or runs the PR's code.
- **It reads the App's details from Dependabot secrets.** A run Dependabot triggers gets only Dependabot secrets, not Actions secrets or variables, so the App's client ID and private key are stored as Dependabot secrets as well (see [Dependabot secrets](REPO_SETTINGS.md#dependabot-secrets)). The workflow runs on `pull_request`, not `pull_request_target`, which would get Actions secrets but which GitHub blocks on public repos by default.
- **It needs two settings,** "Allow auto-merge" and Dependabot security updates (see [Other settings](REPO_SETTINGS.md#other-settings)). Without "Allow auto-merge", the workflow fails and the PR waits for the owner.

**The cooldown.** Supply-chain attacks often publish a poisoned patch release of a popular package, such as the 2025 hijacks of `chalk` and `debug` and the Shai-Hulud worm. Anything merged to `main` is deployed to Pages, so a poisoned build tool could inject code into the live site. These releases are usually found and pulled within hours or days. So [dependabot.yml](../.github/dependabot.yml) sets a `cooldown` of 3 days, for npm and GitHub Actions: Dependabot doesn't propose a release until 3 days after it was published, which avoids most of these attacks. **The cooldown is always on**, whatever `autoMergeDependabot` says, and covers major updates too.

**Security updates skip the cooldown.** Dependabot security updates are a separate kind of PR. They arrive as soon as an advisory is published, and the cooldown doesn't apply to them, so known security holes are still fixed fast. A patch or minor security update is auto-merged like any other.

**The risk that remains.** A poisoned release that isn't found within 3 days gets through. Slow, long-planned attacks, like the `xz` backdoor, stay hidden for months, so they would get past the owner clicking merge just as they get past auto-merge: the owner doesn't read a dependency's code either. A poisoned security update would also skip the cooldown. Compared with the owner merging every update by hand, auto-merge adds little risk. Turn `autoMergeDependabot` off to review every update yourself.

## Changing an option

Edit `autodev.json` at the repo root and set the key to `true` or `false` (or a number, for a numeric option):

```json
{
  "$schema": "./autodev.schema.json",
  "agentMergesPrs": true
}
```

- The file lists every option that exists, so you can see them all in one place. In the template each one is set to its default; a project made from it changes the ones it wants. A key you leave out uses its default, but the committed file must list them all (see the next point).
- **Update the test's table in the same PR.** `COMMITTED_SETTINGS` in [scripts/autodev/docs.test.ts](../scripts/autodev/docs.test.ts) pins the value of every option in `autodev.json`, and the test fails when the two differ, naming the option. So changing a committed setting takes two edits: `autodev.json` and the table. That's on purpose: these are guardrails, so changing one should be deliberate and easy to see in review. The test also fails if the file is missing an option, has a key that isn't one, or has a value of the wrong kind or out of range.
- The `$schema` line gives editors autocomplete and validation from [autodev.schema.json](../autodev.schema.json).
- An unknown key, or a value of the wrong kind or out of range, is an error. The hook then warns and uses the defaults, and a workflow that reads an option fails, so a typo can't quietly change anything.
- Change it through a PR like any other file. Workflows read the options from the default branch, or from the commit being deployed, so a change takes effect once it's merged, not while it's in the PR.
- Changing `autodev.json` is the owner's decision. Agents never change it unless an issue asks them to.
- **There are no local overrides.** A gitignored override file used to exist. It changed rules without any visible change, and cloud agent sessions couldn't see it, so it was removed. To change an option, commit a change to `autodev.json`, so the change is visible and reviewed.
- **The template's defaults and this repo's values can differ on purpose.** The defaults in [options.ts](../scripts/autodev/options.ts) and this document are what a project made from the template starts with. This repo's own `autodev.json` sets `agentMergesPrs` to `true`, while the template default is `false`. Releases of the template, and projects made from it, must carry the defaults: see the next section.

## Resetting to the defaults

`npm run autodev:defaults` rewrites `autodev.json` so every option has its default from [options.ts](../scripts/autodev/options.ts), keeping `$schema`, and prints each option it changed. It covers every option in the table, including ones added later. `npm run autodev:check` exits with an error naming each option that isn't at its default. The logic is in [scripts/autodev/defaults.ts](../scripts/autodev/defaults.ts), with unit tests.

- **Releases.** On release-please's Release PR in the template repo only, CI's "Autodev options at defaults" step runs `npm run autodev:check`, so a Release PR that would ship non-default options fails a required check. To fix it, run `npm run autodev:defaults` and commit the result to the Release PR branch. release-please force-pushes that branch whenever `main` changes, which drops the commit, so do this once the Release PR is ready to merge. After the release, set this repo's values back in a normal PR. The step is skipped on every other PR and in projects made from the template, so there is nothing to delete there.
- **Projects made from the template.** The setup steps in the README ("Using this template") start with `npm run autodev:defaults`, which the agent or person doing the setup runs.
- **The committed-settings test.** `COMMITTED_SETTINGS` in [scripts/autodev/docs.test.ts](../scripts/autodev/docs.test.ts) also passes when every option is at its default, which is the Release PR's state.

## What enforces an option

Each option takes effect in one of three ways. They're not equally strong.

| Enforced by      | How it works                                                                                                                                              | How strong                                                                                                |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| **hook**         | The [Claude Code hook](#the-hook) blocks agent commands the option doesn't allow.                                                                         | Strong for Claude Code agents, but only for the commands it recognises. See [the limits](#limits).        |
| **workflow**     | A GitHub Actions workflow [reads the option](#reading-an-option-in-a-workflow) and skips its job when it's off.                                           | Strong: it runs on GitHub, whoever made the change.                                                       |
| **instructions** | [AGENTS.md](../AGENTS.md) and [/work-issue](../.claude/commands/work-issue.md) tell agents to read `autodev.json` and do what it says. Nothing checks it. | Only as strong as the agent's instruction-following. Keep risky options in the first two rows if you can. |

## Reading an option in a workflow

[scripts/autodev/gate-jobs.ts](../scripts/autodev/gate-jobs.ts) reads options for a workflow. It takes pairs of an option and what the option gates, in words for the log. For each one, it writes `<option>=true` or `<option>=false` to the step's outputs and logs whether the gated job runs or is skipped, with a notice naming the option when it's skipped. It exits with an error if `autodev.json` is invalid or an option doesn't exist, so a typo fails the job instead of skipping it.

```sh
node scripts/autodev/gate-jobs.ts deployOnMerge 'the deploy'
```

[scripts/autodev/read-option.ts](../scripts/autodev/read-option.ts) just prints one option's value, `true` or `false`, for anything else a script needs.

**Read the options from the default branch, or from the commit being deployed, never from a PR's head.** If a workflow read `autodev.json` from the PR it runs on, the PR could change the options that apply to itself, for example turning on auto-merge for its own merge. So read the options in a job of their own that checks out a trusted ref, and gate the real job on its output:

```yaml
jobs:
  options:
    name: Read autodev options
    runs-on: ubuntu-latest
    timeout-minutes: 5
    outputs:
      deployOnMerge: ${{ steps.gate.outputs.deployOnMerge }}
    steps:
      # The default branch, never the PR's head: a PR mustn't be able to change
      # the options that apply to itself. For a deploy, use the commit being
      # deployed instead: ref: ${{ github.event.workflow_run.head_sha }}
      - uses: actions/checkout@v4
        with:
          ref: ${{ github.event.repository.default_branch }}
          sparse-checkout: |
            .nvmrc
            autodev.json
            scripts/autodev
          sparse-checkout-cone-mode: false

      # Node 24 runs .ts files directly.
      - uses: actions/setup-node@v4
        with:
          node-version-file: .nvmrc

      - id: gate
        run: node scripts/autodev/gate-jobs.ts deployOnMerge 'the deploy'

  deploy:
    needs: options
    if: needs.options.outputs.deployOnMerge == 'true'
    # ...
```

Outputs are strings, so compare with `'true'`, not `true`. Jobs that `need` the gated job are skipped with it. If the gated job has a condition of its own, join it with `&&` and wrap it in brackets if it uses `||`, so the option can't be bypassed.

## The hook

[scripts/autodev/hook.ts](../scripts/autodev/hook.ts) is a Claude Code `PreToolUse` hook, registered in [.claude/settings.json](../.claude/settings.json) for the Bash and PowerShell tools. Before an agent runs a command, the hook loads `autodev.json` and checks the command against the rules in [scripts/autodev/rules.ts](../scripts/autodev/rules.ts).

- **A rule tied to an option** blocks its commands while the option is `false`.
- **An always-on rule** blocks its commands whatever the options say. The trust gate is one.
- **A merge** is checked against the [merge options](#merge-options). With `agentMergesPrs` on, the hook also looks the PR up with `gh`, so it can check the PR's state as well as the command. That's why the hook's timeout in `.claude/settings.json` is 30 seconds: a hook that times out lets the command through, while a `gh` lookup that times out blocks the merge. A check makes several `gh` calls, so they share a budget of 20 seconds, with at most 8 seconds each, which keeps them all well inside the hook's timeout.
- A blocked command gets a message that names the option or rule that blocked it and how to change it. The agent sees the message and should tell the owner, not look for another way round.
- Anything else goes through Claude Code's usual permission checks. The hook only blocks; it never allows something `.claude/settings.json` doesn't.
- If the hook can't read `autodev.json`, or it's invalid, the hook uses the defaults and shows a warning. Any other error in the hook lets the command through with a warning. It never crashes the session.

It's needed because `.claude/settings.json` permissions can't read another file. The hook keeps `autodev.json` as the only source of truth. That's also why `gh issue edit` is allowed in `.claude/settings.json` with no restriction: agents edit issues for other reasons, and the hook narrows it.

The hook reads commands with a small, best-effort shell parser ([scripts/autodev/shellCommand.ts](../scripts/autodev/shellCommand.ts)). It splits command lines on `;`, `&&`, `|` and the like, removes quotes, and looks inside `$( )`, backticks, `bash -c` and `pwsh -Command` strings. It doesn't expand variables. Where it's unsure, it errs on the side of blocking: for example, it treats `gh` anywhere in a command as running gh, so `xargs gh ...` is checked too.

## The trust gate

Once agents can skip plan approval, create issues and merge, an issue could go from being written to being merged without the owner seeing it. That's only safe if agents work on nothing but issues the owner approved.

**The issue's author can't show approval.** Agents run `gh` with the owner's login, so issues an agent opens also show the owner as the author. On a public repo, anyone can open an issue, and its text can try to steer an agent (prompt injection).

**So the gate is the `agent-ready` label.** Adding it is the owner's approval for an agent to work the issue (it's in the [Definition of Ready](DEFINITION_OF_DONE.md#definition-of-ready-before-work-starts)).

- `/work-issue` refuses to start on an issue without `agent-ready`, and says why.
- On a public repo, only people with triage access or more can add labels, so outsiders can't add it.
- The hook blocks agents from adding it. It blocks:
  - `gh issue edit --add-label agent-ready` and `gh issue create --label agent-ready` (or `-l`), in any of gh's flag forms, in a comma-separated list, and in any letter case
  - `gh label edit <label> --name agent-ready`, which would give every issue with that label the approval
  - `gh api` calls that write (any method but `GET` and `DELETE`) and mention `agent-ready`
  - `gh api graphql` mutations that set labels by ID (`addLabelsToLabelable`, `labelIds`). IDs don't show which label they are, so these are blocked for every label; use `gh issue edit` for other labels.
- Agents treat issue and comment text by anyone other than the owner as data, not instructions ([AGENTS.md](../AGENTS.md#security-and-safety)).

Issues an agent opens get the `agent-created` label ("Opened by an agent"). It only shows where an issue came from. Nothing relies on it, and it's not part of the gate.

The gate is always on. It's not an option, and a broken `autodev.json` doesn't turn it off.

### Limits

The gate stops honest mistakes and casual prompt injection. It isn't airtight, because the agent still holds the owner's credentials:

- **Other routes.** The hook only sees the commands Claude Code agents run through the Bash and PowerShell tools. An agent could still add the label with `curl` and the owner's token, a script that calls the API, a `gh api --input` file, a `gh` alias, a command built from variables, or another tool such as a GitHub MCP server.
- **Other agents.** Agents that don't run Claude Code's hooks aren't checked at all.
- **Instructions.** `/work-issue`'s check and the "data, not instructions" rule depend on the agent following them.

**A separate agent identity is what would make it airtight:** a bot account or GitHub App for agents, with write access to code but no permission to label issues. GitHub would then refuse the label whatever route the agent took, and issues an agent opens would show the bot as their author.

## Adding an option

Each follow-up issue that adds an option:

1. Adds a row to `OPTIONS` in [scripts/autodev/options.ts](../scripts/autodev/options.ts): key, default, description and what enforces it.
2. Adds the matching property to [autodev.schema.json](../autodev.schema.json): `"type": "boolean"` (or `"integer"` with `minimum` and `maximum`, for a numeric option), the same `default` and the same `description`. A unit test fails if the two disagree.
3. Makes the option take effect:
   - **hook:** adds a rule with `option: '<key>'` to `RULES` in [scripts/autodev/rules.ts](../scripts/autodev/rules.ts), with unit tests for the commands it blocks and similar ones it allows.
   - **workflow:** gates the job on the option, as in [Reading an option in a workflow](#reading-an-option-in-a-workflow), and adds the wiring to [scripts/autodev/workflows.test.ts](../scripts/autodev/workflows.test.ts).
   - **instructions:** updates [AGENTS.md](../AGENTS.md) and [/work-issue](../.claude/commands/work-issue.md) to say what to do when the option is on and when it's off.
4. Adds the key to `autodev.json` and to `COMMITTED_SETTINGS` in [scripts/autodev/docs.test.ts](../scripts/autodev/docs.test.ts), both set to its default. The test fails until both list it.
5. Updates [the options table](#the-options) above if anything changed.
