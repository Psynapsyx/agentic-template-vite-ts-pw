# CLAUDE.md

@AGENTS.md

Instructions for Claude Code. The shared rules for every AI tool are in [AGENTS.md](AGENTS.md), imported above: read them first. This file holds only the Claude-specific parts.

## Project

<!-- TODO(template): put your project's board link here. -->

- Board: https://github.com/users/Psynapsyx/projects/1 (`/work-issue` reads the board's owner and number from this link). Board fields: [docs/PROJECT_BOARD.md](docs/PROJECT_BOARD.md)

## Claude Code specifics

**Cloud sessions:** `gh issue`, `gh pr` and `gh project` use GraphQL, which cloud agent sessions block. Use `gh api` REST commands there: "Cloud sessions" in `.claude/commands/work-issue.md` lists them, and the README says how to run the end-to-end tests there.

**Shortcut:** `/work-issue <number>` (defined in `.claude/commands/work-issue.md`) starts the flow for an issue: it checks `agent-ready`, takes the `agent-working` lock, plans, implements and opens a PR. The lock stays on until the PR is merged or closed, when the agent-lock workflow (`.github/workflows/agent-lock.yml`) removes it. How far it goes without the owner depends on the autodev options in AGENTS.md.

**Hooks:** `.claude/settings.json` runs the autodev hook (`scripts/autodev/hook.ts`), which enforces the options marked "hook" in [docs/AUTODEV.md](docs/AUTODEV.md) (the trust gate and the merge options). It only gates Claude Code; see "Autodev options" in AGENTS.md.

**Formatting hook:** `.claude/settings.json` also runs `.claude/hooks/format-edited-file.mjs` after each `Edit`, `Write` and `MultiEdit`, which runs Prettier on the edited file. It only covers Claude Code: other agents and editors still run `npm run format`, and CI checks it.

**Install hook:** `install-dependencies.mjs` (same folder) runs `npm ci` if no `node_modules`.
