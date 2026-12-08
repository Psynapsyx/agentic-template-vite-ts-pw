// The hook's rules: which agent commands to block, and why. hook.ts runs
// evaluate() on every Bash and PowerShell command an agent is about to run.
//
// A rule is either tied to an autodev option, and applies only while that
// option is false, or always on. The trust gate (only the owner adds the
// agent-ready label) is always on. See docs/AUTODEV.md.
//
// This module must stay free of Node APIs and dependencies.

import type { AutodevConfig } from './config.ts';
import { programName, simpleCommands } from './shellCommand.ts';

/** The label that is the owner's approval for an agent to work an issue. */
export const AGENT_READY_LABEL = 'agent-ready';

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

export type Decision =
  | { readonly action: 'allow' }
  | { readonly action: 'block'; readonly ruleId: string; readonly reason: string };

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

/**
 * Decides whether a command line may run: blocked if any simple command in
 * it matches a rule that applies under this config.
 */
export function evaluate(
  commandLine: string,
  config: AutodevConfig,
  rules: readonly Rule[] = RULES,
): Decision {
  const active = rules.filter((rule) => rule.option === undefined || config[rule.option] !== true);
  for (const words of simpleCommands(commandLine)) {
    const rule = active.find((candidate) => candidate.matches(words));
    if (rule !== undefined) return { action: 'block', ruleId: rule.id, reason: blockReason(rule) };
  }
  return { action: 'allow' };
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

/** The arguments after `gh` in a command, or null if it doesn't run gh. */
export function ghArgs(words: readonly string[]): readonly string[] | null {
  const index = words.findIndex((word) => programName(word) === 'gh');
  return index === -1 ? null : words.slice(index + 1);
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

/** The HTTP method gh api will use: -X if given, else POST if it sends fields. */
function apiMethod(args: readonly string[]): string {
  const explicit = flagValues(args, ['--method', '-X'])[0];
  if (explicit !== undefined) return explicit.toUpperCase();
  const sendsFields = args.some((arg) =>
    ['--field', '--raw-field', '--input', '-f', '-F'].some(
      (flag) => arg === flag || arg.startsWith(flag.startsWith('--') ? `${flag}=` : flag),
    ),
  );
  return sendsFields ? 'POST' : 'GET';
}

/**
 * Every value given to any of the flags, in the forms gh accepts:
 * `--flag value`, `--flag=value`, `-f value`, `-fvalue` and `-f=value`.
 */
function flagValues(args: readonly string[], flags: readonly string[]): string[] {
  const values: string[] = [];
  args.forEach((arg, index) => {
    for (const flag of flags) {
      const next = args[index + 1];
      if (arg === flag && next !== undefined) values.push(next);
      else if (arg.startsWith(`${flag}=`)) values.push(arg.slice(flag.length + 1));
      else if (!flag.startsWith('--') && arg.startsWith(flag) && arg.length > flag.length) {
        values.push(arg.slice(flag.length));
      }
    }
  });
  return values;
}

/** Whether any comma-separated label in the values is agent-ready. */
function hasLabel(values: readonly string[]): boolean {
  return values.some((value) =>
    value.split(',').some((label) => label.trim().toLowerCase() === AGENT_READY_LABEL),
  );
}
