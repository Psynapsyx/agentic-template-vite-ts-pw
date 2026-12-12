<!-- Linked from AGENTS.md. Read it when you pick a PR title's type. -->

# Choosing the PR title type

The PR title decides what appears in the changelog. release-please builds `CHANGELOG.md` and the release notes from the titles of squash-merged PRs, and lists only `feat:`, `fix:` and `!` changes. A feature merged with a `chore:` title is left out of the changelog and doesn't bump the version.

**The product is the template.** A change that gives a template user something new is a feature and uses `feat:`, even when app users never see it: tooling, CI, a workflow, a `/work-issue` step, or a doc that's part of the template's process. `chore:`, `ci:` and `docs:` are for changes that don't add anything a template user would list as a feature: housekeeping, dependency or advisory bumps, tidying, and fixes to wording.

| Change                                                                  | Type        |
| ----------------------------------------------------------------------- | ----------- |
| Set up Vitest                                                           | `feat:`     |
| Add the PR title CI check                                               | `feat:`     |
| Add a step to `/work-issue`, or an autodev option                       | `feat:`     |
| Add a doc that's part of the process, such as the Definition of Done    | `feat:`     |
| Fix a broken workflow or a bug in the app                               | `fix:`      |
| Allowlist an audit advisory, or bump a dependency                       | `chore:`    |
| Change a CI job's settings without adding anything new, such as a cache | `ci:`       |
| Fix the wording of a doc, or a typo                                     | `docs:`     |
| Restructure code without changing what it does                          | `refactor:` |
| Add tests for code that already works                                   | `test:`     |

The issue's type label gives the usual PR title type:

| Issue type   | PR title type                                                                                                 |
| ------------ | ------------------------------------------------------------------------------------------------------------- |
| `type:story` | `feat:`                                                                                                       |
| `type:bug`   | `fix:`                                                                                                        |
| `type:spike` | `docs:` for a decision record, or no PR                                                                       |
| `type:task`  | `feat:` when it adds a template feature, as above; otherwise `chore:`, `ci:`, `docs:`, `refactor:` or `test:` |

When an issue says which type its PR should use, follow it. Add `!` to any of these for a breaking change.
