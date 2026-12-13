<!--
  PR title: a Conventional Commit, e.g. "feat: add search box (#12)". It becomes the commit on main and decides the changelog:
  only feat: (Features), fix: (Bug Fixes) and ! (Breaking Changes) are listed. Anything that gives a template user something new,
  such as tooling, CI or a workflow, is feat:, even if app users never see it. See "Choosing the PR title type" in AGENTS.md.
-->

## Summary

<!-- What changed and why, in 1-3 sentences. -->

Closes #

## Type of change

- [ ] Story / feature
- [ ] Bug fix
- [ ] Task (setup, refactor, CI, docs)
- [ ] Spike output

## How it was tested

<!-- Which tests were added or changed, and what you checked by hand. -->

- Unit tests:
- End-to-end tests:
- Manual checks:

## Issue checkboxes

<!--
  If the agent ticked boxes in the issue: each ticked item and how it was checked (a test name, a command and its output, or a link).
  Otherwise: the items believed done, for the owner to tick. See "Ticking checkboxes" in AGENTS.md.
-->

## Open questions

<!--
  Questions the issue left open that didn't block the work, each with the assumption the code makes.
  A PR with open questions is a draft with the needs-human label. Once every question is answered and the code follows the answers, record each answer here, remove the label and mark the PR ready.
  Remove this section if there are none.
-->

## Scope changes

<!--
  Changes made to the issue's scope or direction while working it, each with why, as allowed by issueChangeFreedom in autodev.json (see "Changing an issue's scope" in AGENTS.md). Link the issue comment that records it.
  Remove this section if there are none.
-->

## Screenshots

<!-- For UI changes: before / after. Delete if not applicable. -->

## Definition of Done

<!-- TODO(template): this link is absolute because relative links don't work in a PR description. Point it at your repo. -->

See [docs/DEFINITION_OF_DONE.md](https://github.com/Psynapsyx/agentic-template-vite-ts-pw/blob/main/docs/DEFINITION_OF_DONE.md).

- [ ] Every acceptance criterion in the linked issue is met
- [ ] New or changed logic has unit tests
- [ ] User-facing flows have or keep end-to-end coverage
- [ ] Lint and all tests pass locally and in CI
- [ ] No unrelated changes; docs updated if behaviour changed
- [ ] No secrets, keys or personal data committed

## AI involvement

<!-- Who did the work. Example: "Implemented by Claude Code; human-reviewed by the owner". -->

- Author (agent / tool):
- Anything the reviewer should look at closely:
