// The autodev options: on/off switches in autodev.json for how much agents and
// automation do without the owner. See docs/AUTODEV.md.
//
// This table is the one place each option is defined. autodev.schema.json must
// match it (schema.test.ts checks that), and the loader rejects any key that
// isn't in it.
//
// Naming rule: `true` always means "more automatic". Things that already
// happen on their own default to `true`; new loosenings of the guardrails
// default to `false`. A numeric option follows the same rule: a higher number
// is always the more automatic, looser setting.
//
// This module must stay free of Node APIs and dependencies: the hook and the
// workflows import it directly with Node's built-in TypeScript type stripping.

/** What makes an option take effect. */
export type EnforcedBy = 'hook' | 'workflow' | 'instructions';

/** What an option can be set to: on/off, or a whole number in a range. */
export type OptionValue = boolean | number;

/** One option: a key in autodev.json. */
export interface OptionDefinition {
  /** The key in autodev.json. */
  readonly key: string;
  /** The value used when autodev.json doesn't set the key. A number makes it a numeric option. */
  readonly default: OptionValue;
  /** Numeric options only: the lowest allowed value. */
  readonly min?: number;
  /** Numeric options only: the highest allowed value. */
  readonly max?: number;
  /** What the option lets happen without the owner. Also used by the schema. */
  readonly description: string;
  /** What makes the option take effect. */
  readonly enforcedBy: EnforcedBy;
}

/**
 * Every option. Each one is added by its own issue, which adds a row here and
 * the matching property to autodev.schema.json. docs/AUTODEV.md describes
 * each option in full.
 */
export const OPTIONS: readonly OptionDefinition[] = [
  // Agent behaviour (#99). Instructions only: .claude/commands/work-issue.md,
  // AGENTS.md and the PR template say what to do either way.
  {
    key: 'agentTicksCheckboxes',
    default: true,
    description:
      'Agents tick issue checkboxes they have verified, and list in the PR how each was checked. When false, they list the items they believe are done, for the owner to tick.',
    enforcedBy: 'instructions',
  },
  {
    key: 'agentMovesBoardStatus',
    default: true,
    description:
      'A workflow moves issues to "In progress" and "In review" on the project board. When false, nothing moves them, and /work-issue says which moves the owner may want to make.',
    enforcedBy: 'workflow',
  },
  {
    key: 'skipPlanApproval',
    default: true,
    description:
      '/work-issue goes straight from the issue to a PR, with its plan in the PR description. When false, it proposes a plan and waits for approval.',
    enforcedBy: 'instructions',
  },
  {
    key: 'agentCreatesIssues',
    default: true,
    description:
      'Agents file follow-up issues themselves, labelled agent-created. When false, they draft the issue text for the owner to file.',
    enforcedBy: 'instructions',
  },
  {
    key: 'agentFixesOwnPrs',
    default: true,
    description:
      "Agents fix their own PR's failed checks and answer its review comments without asking first. When false, they report and propose fixes, and wait for approval before pushing.",
    enforcedBy: 'instructions',
  },
  {
    key: 'parallelAgents',
    default: false,
    description:
      'More than one agent may work on different issues at once, each in its own git worktree. When false, /work-issue refuses to start while another issue has the agent-working label, which stays on an issue until its PR is merged or closed.',
    enforcedBy: 'instructions',
  },
  // The first numeric option (#160). Instructions only, like the options above.
  {
    key: 'issueChangeFreedom',
    default: 3,
    min: 0,
    max: 5,
    description:
      "How much an agent may change an issue's scope or direction, before or after starting, without filing a follow-up issue. 0 allows nothing, 1 rewording only, 2 small tweaks to how a criterion is met, 3 a few closely related criteria and small direction changes, 4 also adjacent work in the same change, 5 anything the PR can still carry. Every change is recorded on the issue and in the PR.",
    enforcedBy: 'instructions',
  },
  // Merge options (#96). The hook enforces them: see merge.ts.
  {
    key: 'agentMergesPrs',
    default: false,
    description:
      'Agents may squash-merge a PR that is not a draft, has passed every required check and closes an agent-ready issue. When false, the hook blocks every merge and the owner merges.',
    enforcedBy: 'hook',
  },
  {
    key: 'agentMergesReleasePr',
    default: false,
    description:
      "Agents may also merge release-please's Release PR, which publishes a version, a tag and a GitHub release. Applies only while agentMergesPrs is true. When false, the hook blocks merging the Release PR and the owner releases.",
    enforcedBy: 'hook',
  },
  // Workflow switches (#97). Each workflow reads its option in an "options"
  // job and skips the gated job when it's false: see gate.ts.
  {
    key: 'reopenUntickedIssues',
    default: true,
    description:
      'The issue-checklist workflow reopens an issue closed as completed while any checkbox in its body is unticked, and comments with the open items. When false, the workflow skips that job.',
    enforcedBy: 'workflow',
  },
  {
    key: 'nudgeIssuesWithoutCheckboxes',
    default: true,
    description:
      'The issue-checklist workflow posts a comment on an issue with no checkboxes, asking for some, keeps it up to date and deletes it once there is one. When false, the workflow skips that job and leaves nudge comments already posted alone.',
    enforcedBy: 'workflow',
  },
  {
    key: 'deployOnMerge',
    default: true,
    description:
      'The deploy workflow deploys to GitHub Pages after CI passes on main. When false, it skips the deploy; running the workflow by hand still deploys.',
    enforcedBy: 'workflow',
  },
  // Dependabot auto-merge (#98). The workflow reads the option from the
  // default branch, like the switches above.
  {
    key: 'autoMergeDependabot',
    default: true,
    description:
      "The Dependabot auto-merge workflow turns on auto-merge (squash) for Dependabot's patch and minor updates, so they merge once every required check passes. Major updates are left for the owner. When false, the workflow skips that job and every Dependabot PR waits for the owner.",
    enforcedBy: 'workflow',
  },
];
