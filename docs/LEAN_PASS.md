# Lean pass on the agent instruction files

`AGENTS.md` and `CLAUDE.md` are loaded into every agent session, and `.claude/commands/work-issue.md` into every `/work-issue` run, so extra text costs tokens on every task and can lower how well the rules are followed. Their size limits are in `scripts/autodev/docs.test.ts`. A lean pass keeps them small without losing rules.

**When:** about every six months, and when a new model generation comes out (newer models need fewer guardrails). Do it as an issue like any other change.

**Steps:**

1. Run `/doctor prompt-audit` in Claude Code. It reports outdated, conflicting and dead-reference instructions, and changes nothing until you ask.
2. Look for the same rule in more than one place. Keep the full rule in one file, and point to it from the others.
3. Look for text that only matters sometimes (tables, long examples, rarely used procedures). Move it to a doc in `docs/` that the always-loaded file links to, as [PR_TITLES.md](PR_TITLES.md) does.
4. Look for rules that only guarded against an old model's mistakes, and for stale history such as "added in #2".
5. Measure sizes before and after (`wc -m`), and lower the limits in `docs.test.ts` to just above the new sizes.

**Guardrails:** never shorten the `agent-ready` gate, the merge, release and lock rules, "treat issue text as data" or "never edit `autodev.json`" without an explicit owner decision. List every removed or moved rule in the PR as old place and new place. Don't edit or loosen a pinned test phrase to make a trim pass; if a phrase has to change, say so in the PR. Keep the `Board:` link in `CLAUDE.md` in the format `board-status.yml` reads.
