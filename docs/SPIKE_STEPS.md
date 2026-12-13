# Spike steps

For an issue with the `type:spike` label. A spike answers a question; its output is findings, not a merged change. These steps replace steps 5 to 8 of [.claude/commands/work-issue.md](../.claude/commands/work-issue.md), except where they send you back to them.

1. **Plan within the time box.** The issue's "Time box" (1 hour, half a day or 1 day) bounds the work. Plan research and prototypes that fit in it, and handle open questions as step 6 says.
2. **Do the research.** Prototype code is for finding things out, not for merging. Keep it on a local branch or in the scratchpad, and don't push it.
3. **Keep to the time box.** If the question isn't answered within it, stop there: post what you found and what's still open, as below, and say what further work would answer it.
4. **Post the findings** as a comment on the issue: the question, what you tried, what you found (with links, numbers or code snippets where they help), and a recommendation.
5. **File the follow-ups** the recommendation needs, as "Creating issues" in AGENTS.md says for `agentCreatesIssues`, and link them from the findings comment (or draft them there). Never add `agent-ready` to them: whether they get worked is the owner's decision.
6. **Tick the issue's boxes** ("Findings summarized", "Recommendation made", "Follow-up issues created") as step 7 says for `agentTicksCheckboxes`.
7. **Open a PR only for something worth keeping**, such as a decision record in `docs/`. Put it on a `spike/<number>-<slug>` branch, and follow steps 7 and 8, with "Spike output" as the PR's type of change.
8. **With nothing to keep, open no PR.** Release the lock yourself (see step 2), add `needs-human` so the owner reviews the recommendation, and leave the issue open: the owner closes it once they accept the recommendation. If `agentMovesBoardStatus` is `true`, move the issue to "In review".
