// The hook's rules: which agent commands to block, and why. hook.ts runs
// evaluate() on every Bash and PowerShell command an agent is about to run.
//
// A rule is either tied to an autodev option, and applies only while that
// option is false, or always on. The trust gate (only the owner adds the
// agent-ready label) is always on. Merges are checked separately, by
// merge.ts, because the decision depends on the PR as well as the command.
// See docs/AUTODEV.md.
//
// This module must stay free of Node APIs and dependencies.

import type { AutodevConfig } from './config.ts';
import { AGENT_READY_LABEL, apiMethod, flagValues, ghArgs } from './ghCommand.ts';
import { decideMerge, parseMergeCommand, type GhRunner } from './merge.ts';
import { simpleCommands } from './shellCommand.ts';

export { AGENT_READY_LABEL, ghArgs };

export interface Rule {
  /** A short name, shown in the block message. */
  readonly id: string;
  /**
   * The autodev option that allows what this rule blocks. The rule applies
   * only while the option is false. With no option, the rule is always on.
   */
  readonly option?: string;
  /** Why it's blocked and what to do instead, as a sentence. */
  readonly why: string;
  /** Whether one simple command, as a list of words, is one this rule blocks. */
  matches(words: readonly string[]): boolean;
}

/**
 * Whether a command may run. `decidedBy` lists the autodev options whose
 * values decided it, if any, so the hook can say when one came from
 * autodev.local.json.
 */
export type Decision =
  | { readonly action: 'allow'; readonly decidedBy?: readonly string[] }
  | {
      readonly action: 'block';
      readonly ruleId: string;
      readonly reason: string;
      readonly decidedBy?: readonly string[];
    };

/** Every rule. Follow-up issues add rules for their options here. */
export const RULES: readonly Rule[] = [
  {
    id: 'agent-ready-label',
    why:
      `Only the owner adds the "${AGENT_READY_LABEL}" label: it is their approval for an agent ` +
      'to work an issue. Ask the owner to add it.',
    matches: addsAgentReadyLabel,
  },
];

/** Used when no way to run gh is given: every PR lookup fails. */
const NO_GH: GhRunner = () => {
  throw new Error('no gh runner was given');
};

/**
 * Decides whether a command line may run: blocked if any simple command in
 * it matches a rule that applies under this config, or is a merge the merge
 * options don't allow. `runGh` looks up the PR a merge names; without it, a
 * merge that needs a lookup is blocked.
 */
export function evaluate(
  commandLine: string,
  config: AutodevConfig,
  rules: readonly Rule[] = RULES,
  runGh: GhRunner = NO_GH,
): Decision {
  const isActive = (rule: Rule) => rule.option === undefined || config[rule.option] !== true;
  // Options that are true and so let a command through that their rule matches.
  const allowedBy = new Set<string>();
  for (const words of simpleCommands(commandLine)) {
    const matching = rules.filter((candidate) => candidate.matches(words));
    const rule = matching.find(isActive);
    if (rule !== undefined) {
      const block = { action: 'block', ruleId: rule.id, reason: blockReason(rule) } as const;
      return rule.option === undefined ? block : { ...block, decidedBy: [rule.option] };
    }
    for (const inactive of matching)
      if (inactive.option !== undefined) allowedBy.add(inactive.option);

    const merge = parseMergeCommand(words);
    if (merge !== null) {
      const decision = decideMerge(merge, config, runGh);
      if (decision.action === 'block') return decision;
      for (const option of decision.decidedBy ?? []) allowedBy.add(option);
    }
  }
  return allowedBy.size === 0
    ? { action: 'allow' }
    : { action: 'allow', decidedBy: [...allowedBy] };
}

/** The message an agent sees when a rule blocks its command. */
export function blockReason(rule: Rule): string {
  if (rule.option === undefined) {
    return (
      `Blocked by the "${rule.id}" rule. ${rule.why} ` +
      'This rule is always on: it is not an autodev option. See docs/AUTODEV.md.'
    );
  }
  return (
    `Blocked by the autodev option "${rule.option}", which is false. ${rule.why} ` +
    `To allow this, the owner can set "${rule.option}": true in autodev.json. See docs/AUTODEV.md.`
  );
}

/**
 * Whether a command adds the agent-ready label to an issue, or makes another
 * label into it:
 * - gh issue edit --add-label, gh issue create --label / -l
 * - gh label edit --name / -n (renaming a label onto issues that have it)
 * - gh api calls that write and mention the label, and GraphQL mutations
 *   that set labels by ID, which can't be told apart by name
 */
export function addsAgentReadyLabel(words: readonly string[]): boolean {
  const args = ghArgs(words);
  if (args === null) return false;
  const [group, action] = args.filter((arg) => !arg.startsWith('-'));

  if (group === 'issue' && (action === 'edit' || action === 'create')) {
    return hasLabel(flagValues(args, ['--add-label', '--label', '-l']));
  }
  if (group === 'label' && action === 'edit') {
    return hasLabel(flagValues(args, ['--name', '-n']));
  }
  if (group === 'api') return apiSetsAgentReady(args);
  return false;
}

function apiSetsAgentReady(args: readonly string[]): boolean {
  const method = apiMethod(args);
  // DELETE can only take the label away (or delete it), never add it.
  if (method === 'GET' || method === 'DELETE') return false;
  const text = args.join(' ').toLowerCase();
  if (args.includes('graphql')) {
    return /addlabelstolabelable|labelids/.test(text) || text.includes(AGENT_READY_LABEL);
  }
  return text.includes(AGENT_READY_LABEL);
}

/** Whether any comma-separated label in the values is agent-ready. */
function hasLabel(values: readonly string[]): boolean {
  return values.some((value) =>
    value.split(',').some((label) => label.trim().toLowerCase() === AGENT_READY_LABEL),
  );
}
