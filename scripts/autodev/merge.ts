// The merge rules: whether an agent may merge a PR, under the agentMergesPrs
// and agentMergesReleasePr options. See "Merge options" in docs/AUTODEV.md.
//
// Unlike the other rules, these can't decide from the command alone: whether
// a merge is allowed depends on the PR (is it a draft, have its checks passed,
// is it the Release PR). So the hook passes in a way to run gh, and this
// module looks the PR up with it. Tests pass a fake.
//
// This module must stay free of Node APIs and dependencies.

import type { AutodevConfig } from './config.ts';
import { AGENT_READY_LABEL, apiMethod, flagValues, ghArgs } from './ghCommand.ts';
import type { Decision } from './rules.ts';

/** The label release-please puts on its Release PR until it's released. */
export const RELEASE_PR_LABEL = 'autorelease: pending';
/** The start of the Release PR's head branch. */
export const RELEASE_BRANCH_PREFIX = 'release-please--';

/** The id in block messages when a merge breaks a condition, not an option. */
export const MERGE_CONDITIONS_RULE = 'merge-conditions';

/** Runs gh with these arguments and returns its stdout. Throws if it fails. */
export type GhRunner = (args: readonly string[]) => string;

/** A command that merges a PR, as the hook read it. */
export interface MergeCommand {
  /** `gh pr merge`, or `gh api` to a PR's merge endpoint. */
  readonly form: 'pr merge' | 'api';
  /** The PR's number, URL or branch, or null for the current branch's PR. */
  readonly pr: string | null;
  /** The repo as OWNER/REPO, or null for the current repo. */
  readonly repo: string | null;
  /** Whether the command asks for a squash merge. */
  readonly squash: boolean;
  /** Anything else about the command that an agent may never use. */
  readonly forbidden: readonly string[];
}

/** What the merge rules need to know about a PR. */
export interface PullRequestInfo {
  readonly number: number;
  readonly isDraft: boolean;
  readonly labels: readonly string[];
  readonly headRefName: string;
  /** Each required check's name and gh's result bucket (pass, fail, pending...). */
  readonly requiredChecks: readonly { readonly name: string; readonly bucket: string }[];
  /** The issues the PR closes when merged, with their labels. */
  readonly closingIssues: readonly {
    readonly number: number;
    readonly labels: readonly string[];
  }[];
}

// gh pr merge flags that take a value, so the value isn't read as the PR.
const PR_MERGE_VALUE_FLAGS = new Set([
  '--repo',
  '-R',
  '--body',
  '-b',
  '--body-file',
  '-F',
  '--subject',
  '-t',
  '--author-email',
  '-A',
  '--match-head-commit',
]);

// A REST path to a PR's merge endpoint, with or without the API host.
const MERGE_ENDPOINT = /(?:^|\/)repos\/([^/\s]+)\/([^/\s]+)\/pulls\/(\d+)\/merge\/?(?:\?.*)?$/;

// GraphQL mutations that merge, or set up a merge, by node ID.
const GRAPHQL_MERGE = /mergepullrequest|enablepullrequestautomerge|enqueuepullrequest/;

/**
 * Reads one simple command as a merge, or returns null if it doesn't merge a
 * PR. Recognises `gh pr merge`, and `gh api` writes to
 * repos/OWNER/REPO/pulls/N/merge and GraphQL merge mutations.
 */
export function parseMergeCommand(words: readonly string[]): MergeCommand | null {
  const args = ghArgs(words);
  if (args === null) return null;
  const [group, action] = args.filter((arg) => !arg.startsWith('-'));
  if (group === 'pr' && action === 'merge') return parsePrMerge(args);
  if (group === 'api') return parseApiMerge(args);
  return null;
}

function parsePrMerge(args: readonly string[]): MergeCommand | null {
  // Turning auto-merge off doesn't merge anything.
  if (args.includes('--disable-auto')) return null;

  const rest = args.slice(args.indexOf('merge') + 1);
  let pr: string | null = null;
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i] ?? '';
    if (PR_MERGE_VALUE_FLAGS.has(arg)) i++;
    else if (!arg.startsWith('-') && pr === null) pr = arg;
  }

  const forbidden: string[] = [];
  if (args.includes('--admin')) forbidden.push('--admin, which bypasses the branch rules');
  if (args.includes('--auto')) {
    forbidden.push('--auto, which merges later without checking the PR again');
  }
  return {
    form: 'pr merge',
    pr,
    repo: flagValues(rest, ['--repo', '-R'])[0] ?? null,
    squash: args.includes('--squash') || args.includes('-s'),
    forbidden,
  };
}

function parseApiMerge(args: readonly string[]): MergeCommand | null {
  const method = apiMethod(args);
  if (method === 'GET') return null;

  if (args.includes('graphql')) {
    if (!GRAPHQL_MERGE.test(args.join(' ').toLowerCase())) return null;
    return {
      form: 'api',
      pr: null,
      repo: null,
      squash: false,
      forbidden: ['a GraphQL merge mutation, which names the PR by an ID the hook cannot check'],
    };
  }

  const path = args.map((arg) => MERGE_ENDPOINT.exec(arg)).find((match) => match !== null);
  if (path === undefined) return null;
  const [, owner, repo, number] = path;
  const placeholder = owner === '{owner}' && repo === '{repo}';

  const fields = flagValues(args, ['--field', '--raw-field', '-f', '-F']);
  const forbidden: string[] = [];
  if (args.some((arg) => arg === '--input' || arg.startsWith('--input='))) {
    forbidden.push('--input, which sends fields the hook cannot check');
  }
  return {
    form: 'api',
    pr: number ?? null,
    repo: placeholder ? null : `${owner}/${repo}`,
    squash: fields.some((field) => field.trim().toLowerCase() === 'merge_method=squash'),
    forbidden,
  };
}

/** Whether a PR is release-please's Release PR, by its label or its branch. */
export function isReleasePr(pr: PullRequestInfo): boolean {
  return pr.labels.includes(RELEASE_PR_LABEL) || pr.headRefName.startsWith(RELEASE_BRANCH_PREFIX);
}

/**
 * Looks a PR up with gh: its state, its required checks, and the labels of
 * the issues it closes. Throws if gh fails or prints something unexpected.
 */
export function lookUpPullRequest(command: MergeCommand, runGh: GhRunner): PullRequestInfo {
  const target = [...(command.pr === null ? [] : [command.pr])];
  const repo = command.repo === null ? [] : ['--repo', command.repo];

  const view = parseJson(
    runGh([
      'pr',
      'view',
      ...target,
      ...repo,
      '--json',
      'number,isDraft,labels,headRefName,closingIssuesReferences',
    ]),
  ) as {
    number: number;
    isDraft: boolean;
    labels: { name: string }[];
    headRefName: string;
    closingIssuesReferences: { number: number; url: string }[];
  };

  // Ask for the checks by number, so both calls see the same PR.
  let requiredChecks: PullRequestInfo['requiredChecks'];
  try {
    requiredChecks = parseJson(
      runGh(['pr', 'checks', String(view.number), ...repo, '--required', '--json', 'name,bucket']),
    ) as { name: string; bucket: string }[];
  } catch {
    // gh fails when a PR has no required checks reported yet.
    requiredChecks = [];
  }

  const closingIssues = view.closingIssuesReferences.map((issue) => {
    const { labels } = parseJson(runGh(['issue', 'view', issue.url, '--json', 'labels'])) as {
      labels: { name: string }[];
    };
    return { number: issue.number, labels: labels.map((label) => label.name) };
  });

  return {
    number: view.number,
    isDraft: view.isDraft,
    labels: view.labels.map((label) => label.name),
    headRefName: view.headRefName,
    requiredChecks,
    closingIssues,
  };
}

function parseJson(text: string): unknown {
  const value: unknown = JSON.parse(text);
  if (typeof value !== 'object' || value === null) throw new Error(`unexpected gh output: ${text}`);
  return value;
}

/**
 * Decides whether a merge may run:
 * - agentMergesPrs false: blocked, without looking the PR up.
 * - agentMergesPrs true: only a squash merge, with no forbidden flags, of a
 *   PR that isn't a draft and has passed every required check. A normal PR
 *   must close an agent-ready issue. The Release PR also needs
 *   agentMergesReleasePr; it closes no issues.
 */
export function decideMerge(
  command: MergeCommand,
  config: AutodevConfig,
  runGh: GhRunner,
): Decision {
  if (config.agentMergesPrs !== true) {
    return optionBlock(
      'agentMergesPrs',
      'The owner merges PRs. Tell the owner the PR is ready for review.',
      ['agentMergesPrs'],
    );
  }

  const unmet: string[] = [...command.forbidden];
  if (!command.squash) {
    unmet.push(
      command.form === 'api'
        ? 'it must ask for a squash merge (-f merge_method=squash)'
        : 'it must use --squash',
    );
  }

  let pr: PullRequestInfo;
  try {
    pr = lookUpPullRequest(command, runGh);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return conditionsBlock(
      [`the hook couldn't look the PR up to check it (${detail})`],
      ['agentMergesPrs'],
    );
  }

  const release = isReleasePr(pr);
  const decidedBy = release ? ['agentMergesPrs', 'agentMergesReleasePr'] : ['agentMergesPrs'];
  if (release && config.agentMergesReleasePr !== true) {
    return optionBlock(
      'agentMergesReleasePr',
      `PR #${pr.number} is the Release PR: merging it publishes a version, a tag and a GitHub ` +
        'release. The owner releases by merging it.',
      decidedBy,
    );
  }

  if (pr.isDraft) unmet.push(`PR #${pr.number} is a draft`);
  const notPassed = pr.requiredChecks.filter((check) => check.bucket !== 'pass');
  if (pr.requiredChecks.length === 0) {
    unmet.push(`PR #${pr.number} has no required checks reported yet`);
  } else if (notPassed.length > 0) {
    const list = notPassed.map((check) => `${check.name} (${check.bucket})`).join(', ');
    unmet.push(`PR #${pr.number} has required checks that haven't passed: ${list}`);
  }
  if (!release) {
    const approved = pr.closingIssues.some((issue) =>
      issue.labels.some((label) => label.toLowerCase() === AGENT_READY_LABEL),
    );
    if (!approved) {
      unmet.push(`PR #${pr.number} doesn't close an issue with the "${AGENT_READY_LABEL}" label`);
    }
  }

  return unmet.length === 0 ? { action: 'allow', decidedBy } : conditionsBlock(unmet, decidedBy);
}

/** The block message for a merge while its option is false. */
function optionBlock(option: string, why: string, decidedBy: readonly string[]): Decision {
  return {
    action: 'block',
    ruleId: option,
    decidedBy,
    reason:
      `Blocked by the autodev option "${option}", which is false. ${why} ` +
      `To allow this, the owner can set "${option}": true in autodev.json. See docs/AUTODEV.md.`,
  };
}

function conditionsBlock(unmet: readonly string[], decidedBy: readonly string[]): Decision {
  return {
    action: 'block',
    ruleId: MERGE_CONDITIONS_RULE,
    decidedBy,
    reason:
      'Blocked by the "merge-conditions" rule. An agent may merge only with --squash, and only a ' +
      'PR that is not a draft, has passed every required check, and closes an ' +
      `"${AGENT_READY_LABEL}" issue (the Release PR closes none). Not met: ${unmet.join('; ')}. ` +
      'See "Merge options" in docs/AUTODEV.md.',
  };
}
