# CLAUDE.md

@AGENTS.md

Instructions for Claude Code. The shared rules for every AI tool are in [AGENTS.md](AGENTS.md), imported above: read them first. This file holds only the Claude-specific parts.

## Project

<!-- TODO(template): put your project's board link here. -->

- Board: https://github.com/users/Psynapsyx/projects/1 (`/work-issue` reads the board's owner and number from this link)

## Claude Code specifics

**Cloud sessions:** `gh issue`, `gh pr` and `gh project` use GraphQL, which cloud agent sessions block. Use `gh api` REST commands there: "Cloud sessions" in `.claude/commands/work-issue.md` lists them, and the README says how to run the end-to-end tests there.

**Shortcut:** in Claude Code, `/work-issue <number>` (defined in `.claude/commands/work-issue.md`) starts this flow for an issue. It checks the issue has `agent-ready`, takes the `agent-working` lock, plans, implements and opens a PR. The lock means "an agent has this issue": it stays on after the PR opens, and the agent-lock workflow (`.github/workflows/agent-lock.yml`) removes it when the PR is merged or closed, or the issue is closed. With `parallelAgents` off, no new work starts until then. Whether it waits for plan approval, moves the board and fixes its own PR depends on the [autodev options](#autodev-options).

**Hooks:** `.claude/settings.json` runs the autodev hook (`scripts/autodev/hook.ts`), which enforces the options marked "hook" in [docs/AUTODEV.md](docs/AUTODEV.md) (the trust gate and the merge options). It only gates Claude Code; see "Autodev options" in AGENTS.md.
