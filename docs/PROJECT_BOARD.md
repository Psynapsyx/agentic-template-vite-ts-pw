<!-- Linked from CLAUDE.md and the README. Read it to know what each board field means and who sets it. -->

# The project board

The board is the one linked as "Board:" in [CLAUDE.md](../CLAUDE.md). It is a GitHub Project owned by the repo's owner. Issues reach it on their own: the board's auto-add workflow puts every new issue in **Backlog**, including ones an agent files through the API.

## Fields

| Field          | Meaning                                                          | Who sets it, and when                                                                                                                                                                                               | In use? |
| -------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| **Status**     | Where the issue is: Backlog, Ready, In progress, In review, Done | Automatic: Backlog when the issue is added, **In progress** when it gets `agent-working`, **In review** when a PR that closes it opens, **Done** when the PR merges. By hand: the owner moves Backlog to Ready.     | Yes     |
| **Start date** | The day work on the issue started                                | Automatic, never overwritten: [board-status.yml](../.github/workflows/board-status.yml) when the issue gets `agent-working`, [start-date.yml](../.github/workflows/start-date.yml) on the first push of its branch. | Yes     |
| Priority       | How urgent                                                       | Not set. Priority is the `priority:P*` label, set by hand when the issue is written. Nothing syncs it to this field (parked in [#164](https://github.com/Psynapsyx/agentic-template-vite-ts-pw/issues/164)).        | No      |
| Size           | A t-shirt size                                                   | Not set, and kept so a project can choose to use it.                                                                                                                                                                | No      |
| Estimate       | Story points for perceived complexity                            | Not set (parked in [#165](https://github.com/Psynapsyx/agentic-template-vite-ts-pw/issues/165)).                                                                                                                    | No      |
| Target date    | When an issue should be done                                     | Not set (parked in [#176](https://github.com/Psynapsyx/agentic-template-vite-ts-pw/issues/176)).                                                                                                                    | No      |
| Iteration      | A planning period                                                | Not set (parked in [#176](https://github.com/Psynapsyx/agentic-template-vite-ts-pw/issues/176)).                                                                                                                    | No      |

The other columns a table view can show (Labels, Milestone, Linked pull requests, Sub-issues progress, Parent issue) come from the issue itself. The issue's **type** is its `type:*` label (`task`, `story`, `bug` or `spike`), also set by hand; it isn't a board field. How relationships between issues should be used (sub-issues, blocked by, relates to) is undecided, and parked in [#167](https://github.com/Psynapsyx/agentic-template-vite-ts-pw/issues/167). Each parked issue adds its own section here when it is built.

## Start date

- **When it is set:** when work starts, by a workflow, so it needs the `BOARD_TOKEN` secret ([setup](REPO_SETTINGS.md#board-token)). There is no autodev option for it.
- **Moving to In progress counts, with one gap.** The workflow that moves an issue to In progress (the `agent-working` label) sets the date in the same step. A card dragged to In progress by hand does not: GitHub doesn't send workflows an event for board field changes on a user-owned board, so nothing can react. In that case the first push of the issue's branch sets it, or set it by hand.
- **Never overwritten.** If the issue already has a date, both workflows leave it.
- **Backfill:** closed issues that predate this get their date from **Actions > Backfill start dates**, run by hand once. It uses the earliest commit of the merged PRs that mention the issue, or the day the issue was opened if there are none. Run it with "dry run" on first to see the dates.

## Views

Views can only be changed by hand in the board's UI, not through the API.

| View           | Layout  | Shows                                                                                |
| -------------- | ------- | ------------------------------------------------------------------------------------ |
| Backlog        | Board   | Issues in columns by Status                                                          |
| Priority board | Board   | Issues by Priority field. Empty, because Priority isn't set (use the labels instead) |
| Team items     | Table   | Every issue, grouped by Status, with Milestone and Labels                            |
| Roadmap        | Roadmap | Issues on a timeline. Needs Start date or Target date to place them                  |
| My items       | Table   | Issues assigned to you                                                               |
| Milestones     | Table   | Issues grouped by Milestone                                                          |

"Show hierarchy" is on in the table views, so a sub-issue appears under its parent rather than in the main list. Turn it off in a view to list every issue flat.

## Creating issues

Use the issue template for the type (`.github/ISSUE_TEMPLATE/`). Every issue needs a `type:*` label (the template sets it), a `priority:P*` label and a milestone, all set by hand when it's written, and at least one checkbox. The milestone is "Someday / Maybe" if the issue isn't planned (the Definition of Ready says so). Estimates and relationships aren't part of the process yet; they're parked in #165 and #167. An agent that files an issue follows the same rules, adds `agent-created`, and never adds `agent-ready`. Nothing else needs setting: the board fills Status and Start date.
