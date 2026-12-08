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
  /**
   * The commit the PR's head must still be at for GitHub to merge it:
   * --match-head-commit, or the sha field with gh api. Null if not given.
   */
  readonly headCommit: string | null;
  /** Anything else about the command that an agent may never use. */
  readonly forbidden: readonly string[];
}

/** What the merge rules need to know about a PR. */
export interface PullRequestInfo {
  readonly number: number;
  readonly isDraft: boolean;
  readonly labels: readonly string[];
  readonly headRefName: string;
  /** The SHA of the PR's latest commit. */
  readonly headRefOid: string;
  /**
   * The names of the checks the base branch's rules require, or the reason
   * they couldn't be read.
   */
  readonly requiredCheckNames: readonly string[] | { readonly error: string };
  /** Every check on the PR's latest commit, with gh's result bucket (pass, fail, pending...). */
  readonly checks: readonly { readonly name: string; readonly bucket: string }[];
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
    headCommit: flagValues(rest, ['--match-head-commit'])[0] ?? null,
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
      headCommit: null,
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
    headCommit: fieldValue(fields, 'sha'),
    forbidden,
  };
}

/** The value of a gh api field such as `sha=abc`, or null if it isn't sent. */
function fieldValue(fields: readonly string[], name: string): string | null {
  const field = fields.find((candidate) => candidate.trim().startsWith(`${name}=`));
  return field === undefined ? null : field.trim().slice(name.length + 1);
}

/** Whether a PR is release-please's Release PR, by its label or its branch. */
export function isReleasePr(pr: PullRequestInfo): boolean {
  return pr.labels.includes(RELEASE_PR_LABEL) || pr.headRefName.startsWith(RELEASE_BRANCH_PREFIX);
}

/**
 * Looks a PR up with gh: its state and latest commit, the checks its base
 * branch's rules require, the checks on its latest commit, and the labels of
 * the issues it closes. Throws if gh fails to find the PR or prints something
 * unexpected.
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
      'number,isDraft,labels,headRefName,headRefOid,baseRefName,closingIssuesReferences',
    ]),
  ) as {
    number: number;
    isDraft: boolean;
    labels: { name: string }[];
    headRefName: string;
    headRefOid: string;
    baseRefName: string;
    closingIssuesReferences: { number: number; url: string }[];
  };

  // The required checks come from the rules, not from the checks that have
  // reported: right after a push, a required check may not have started yet.
  let requiredCheckNames: PullRequestInfo['requiredCheckNames'];
  try {
    const repoPath = command.repo ?? '{owner}/{repo}';
    const branch = encodeURIComponent(view.baseRefName);
    requiredCheckNames = requiredChecksFromRules(
      parseJson(runGh(['api', `repos/${repoPath}/rules/branches/${branch}`])),
    );
  } catch (error) {
    requiredCheckNames = { error: error instanceof Error ? error.message : String(error) };
  }

  // Ask for the checks by number, so both calls see the same PR.
  let checks: PullRequestInfo['checks'];
  try {
    checks = parseJson(
      runGh(['pr', 'checks', String(view.number), ...repo, '--json', 'name,bucket']),
    ) as { name: string; bucket: string }[];
  } catch {
    // gh fails when no checks have reported on the latest commit yet.
    checks = [];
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
    headRefOid: view.headRefOid,
    requiredCheckNames,
    checks,
    closingIssues,
  };
}

/**
 * The check names every required_status_checks rule asks for, from the
 * rules API's list of rules that apply to a branch.
 */
export function requiredChecksFromRules(rules: unknown): string[] {
  if (!Array.isArray(rules)) throw new Error('unexpected rules from gh api');
  const names = new Set<string>();
  for (const rule of rules as { type?: unknown; parameters?: unknown }[]) {
    if (rule.type !== 'required_status_checks') continue;
    const parameters = rule.parameters as { required_status_checks?: { context?: unknown }[] };
    for (const check of parameters.required_status_checks ?? []) {
      if (typeof check.context === 'string') names.add(check.context);
    }
  }
  return [...names];
}

function parseJson(text: string): unknown {
  const value: unknown = JSON.parse(text);
  if (typeof value !== 'object' || value === null) throw new Error(`unexpected gh output: ${text}`);
  return value;
}

/**
 * Decides whether a merge may run:
 * - agentMergesPrs false: blocked, without looking the PR up.
 * - agentMergesPrs true: only a squash merge, with no forbidden flags, that
 *   names the PR's latest commit (so GitHub refuses it if a push lands after
 *   this check), of a PR that isn't a draft and has passed every check the
 *   base branch's rules require. A normal PR must close an agent-ready issue.
 *   The Release PR also needs agentMergesReleasePr; it closes no issues.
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

  unmet.push(...headCommitProblems(command, pr));
  if (pr.isDraft) unmet.push(`PR #${pr.number} is a draft`);
  unmet.push(...requiredCheckProblems(pr));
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

/**
 * The merge must name the commit the hook checked, so GitHub refuses it if a
 * push lands between the hook's check and the merge.
 */
function headCommitProblems(command: MergeCommand, pr: PullRequestInfo): string[] {
  const how =
    command.form === 'api' ? `-f sha=${pr.headRefOid}` : `--match-head-commit ${pr.headRefOid}`;
  if (command.headCommit === null) {
    return [`it must name the PR's latest commit, with ${how}`];
  }
  if (command.headCommit.toLowerCase() !== pr.headRefOid.toLowerCase()) {
    return [
      `it names commit ${command.headCommit}, but the PR's latest commit is ${pr.headRefOid} ` +
        `(use the full SHA: ${how})`,
    ];
  }
  return [];
}

/**
 * Every check the base branch's rules require must have passed on the PR's
 * latest commit. A required check that hasn't reported yet hasn't passed.
 */
function requiredCheckProblems(pr: PullRequestInfo): string[] {
  const required = pr.requiredCheckNames;
  if (!Array.isArray(required)) {
    const { error } = required as { error: string };
    return [`the hook couldn't read the required checks from the branch rules (${error})`];
  }
  if (required.length === 0) {
    return ["the branch rules require no checks, so the hook can't tell the PR has passed them"];
  }
  const notPassed = required.flatMap((name) => {
    const runs = pr.checks.filter((check) => check.name === name);
    if (runs.length === 0) return [`${name} (not reported yet)`];
    const failing = runs.find((check) => check.bucket !== 'pass');
    return failing === undefined ? [] : [`${name} (${failing.bucket})`];
  });
  return notPassed.length === 0
    ? []
    : [`PR #${pr.number} has required checks that haven't passed: ${notPassed.join(', ')}`];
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
      'Blocked by the "merge-conditions" rule. An agent may merge only with --squash and ' +
      "--match-head-commit <the PR's latest commit>, and only a PR that is not a draft, has " +
      'passed every check the branch rules require, and closes an ' +
      `"${AGENT_READY_LABEL}" issue (the Release PR closes none). Not met: ${unmet.join('; ')}. ` +
      'See "Merge options" in docs/AUTODEV.md.',
  };
}

/** Runs gh like GhRunner, but gives up after `timeoutMs`. */
export type TimedGhRunner = (args: readonly string[], timeoutMs: number) => string;

/**
 * Wraps a gh runner so all its calls together fit in one time budget. Each
 * call gets at most `perCallMs`, and never more than the budget has left; once
 * the budget is spent, a call throws instead of running. A merge whose lookup
 * runs out of time is then blocked, rather than the hook itself timing out,
 * which would let the command through.
 */
export function withTimeBudget(
  run: TimedGhRunner,
  budgetMs: number,
  perCallMs: number,
  now: () => number,
): GhRunner {
  const deadline = now() + budgetMs;
  return (args) => {
    const left = deadline - now();
    if (left <= 0) throw new Error(`gh lookups took longer than ${budgetMs / 1000} seconds`);
    return run(args, Math.min(perCallMs, left));
  };
}
