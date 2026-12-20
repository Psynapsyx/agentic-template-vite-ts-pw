# Definition of Done

A story, bug or task is **done** only when every item below is true. Agents check these before opening a PR; the reviewer checks them before merging.

## Code

- [ ] Every acceptance criterion in the issue is met
- [ ] Code follows the conventions in [AGENTS.md](../AGENTS.md)
- [ ] No unrelated changes in the PR
- [ ] No secrets, keys or personal data committed

## Tests

- [ ] New or changed logic is covered by unit tests
- [ ] Each user-facing acceptance criterion has an end-to-end test
- [ ] Each new UI state has an axe scan in its end-to-end test (`expectNoAccessibilityViolations` in `e2e/accessibility.ts`). A clean scan is not proof of accessibility: also check keyboard use by hand
- [ ] Bug fixes include a test that failed before the fix: pushed in its own commit before the fix, so CI showed it failing, with the failure quoted in the PR's "How it was tested" section
- [ ] `npm run check` passes locally (audit, lint, format, unit tests, build and end-to-end tests), and CI passes

## Review

- [ ] PR template filled in, including "How it was tested" and "AI involvement"
- [ ] Reviewed and approved by the owner (named in the Project section of [AGENTS.md](../AGENTS.md))
- [ ] Merged to `main`, and the issue closed by the merge

## Docs

- [ ] README or other docs updated if behaviour, setup or commands changed
- [ ] A change that adds to `AGENTS.md`, `CLAUDE.md` or `.claude/commands/work-issue.md` says in the PR what it removed or shortened, or why nothing could be (these files are loaded into every agent run; see their size limits in `scripts/autodev/docs.test.ts`, and [LEAN_PASS.md](LEAN_PASS.md) for the recurring clean-up)

## Spikes

A spike's output is findings, not a merged change, so the lists above apply only to a PR it opens for something worth keeping. A spike is done when:

- [ ] Findings and a recommendation are posted as a comment on the issue, within the issue's time box (or, if the time box ran out, what was found and what's still open)
- [ ] Follow-up issues are filed, or drafted for the owner, as `agentCreatesIssues` in [autodev.json](../autodev.json) says, none with `agent-ready`
- [ ] The owner has accepted the recommendation and closed the issue

## Definition of Ready (before work starts)

An issue is ready for an agent to pick up when the items below are true. A bug also needs filled-in "Steps to reproduce" and "Expected result" sections: without them `/work-issue` stops and asks.

- [ ] The goal is clear (user story or task description)
- [ ] Acceptance criteria or "Done when" items are written as checkboxes and are testable (an issue with no checkboxes gets a nudge comment)
- [ ] It's small enough to finish in one PR (roughly a day of work or less)
- [ ] It has a type label, a priority label and a milestone ("Someday / Maybe" if it isn't planned)
- [ ] The owner has added the `agent-ready` label. Adding it is the owner's approval for an agent to work the issue: `/work-issue` won't start without it, and agents can't add it themselves (see [AUTODEV.md](AUTODEV.md#the-trust-gate))
