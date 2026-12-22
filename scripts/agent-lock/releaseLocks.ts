// Releases the agent-working lock when an issue's work is over. /work-issue
// keeps the lock on an issue until its PR is merged or closed, but the agent
// isn't around then, so .github/workflows/agent-lock.yml calls this module
// when a PR or an issue closes.
//
// This module must stay free of Node APIs and dependencies: the workflow
// imports it directly with Node's built-in TypeScript type stripping.

/** The label /work-issue adds to mark that an agent has an issue. */
export const LOCK_LABEL = 'agent-working';

/** The repository the workflow runs in. References to other repos are ignored. */
export interface Repo {
  owner: string;
  repo: string;
}

/** The parts of a closed pull request that can name its issues. */
export interface PullRequestRefs {
  title: string;
  body?: string | null;
  /** The PR's branch name, e.g. feat/12-search-box. */
  headRef: string;
}

// GitHub's closing keywords, in any case, with an optional colon.
const CLOSING_KEYWORD = String.raw`\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\b:?\s+`;
// An issue in the form #12, owner/repo#12 or https://github.com/owner/repo/issues/12.
const ISSUE_REF = String.raw`(?:https://github\.com/([\w.-]+)/([\w.-]+)/issues/|([\w.-]+)/([\w.-]+)#|#)(\d+)\b`;

/**
 * Returns the issue numbers a pull request is linked to, in this repo, sorted
 * and without duplicates:
 *
 * - issues its body closes with a closing keyword ("Closes #12", "fixes: #12"),
 *   ignoring fenced code blocks, inline code spans and HTML comments, as
 *   GitHub does;
 * - the issue in its branch name, `<type>/<number>-<slug>` (see AGENTS.md);
 * - the issue at the end of its title, `feat: add search box (#12)`.
 *
 * Other mentions of an issue in the body don't count: "Follow-up: #13" names
 * an issue that another agent may have, and must stay locked.
 */
export function findLinkedIssues(pr: PullRequestRefs, repo: Repo): number[] {
  const numbers = new Set<number>();

  const body = stripIgnored(pr.body ?? '');
  for (const match of body.matchAll(new RegExp(CLOSING_KEYWORD + ISSUE_REF, 'gi'))) {
    const owner = match[1] ?? match[3];
    const name = match[2] ?? match[4];
    if (owner !== undefined && !isSameRepo(owner, name ?? '', repo)) continue;
    numbers.add(Number(match[5]));
  }

  const branch = /^[a-z]+\/(\d+)-/i.exec(pr.headRef);
  if (branch) numbers.add(Number(branch[1]));

  const title = /\(#(\d+)\)\s*$/.exec(pr.title);
  if (title) numbers.add(Number(title[1]));

  numbers.delete(0);
  return [...numbers].sort((a, b) => a - b);
}

// An inline code span, as CommonMark defines it: a run of backticks, then
// anything up to the next run of exactly as many backticks. A span can wrap
// onto the next line, but not across a blank line, which ends the paragraph.
const CODE_SPAN = /(?<!`)(`+)(?!`)(?:(?!\n[ \t]*\n)[\s\S])*?(?<!`)\1(?!`)/g;

// Removing a comment can join the text around it into a new comment marker
// (`<!<!-- x -->--` leaves `<!--`), so repeat until nothing changes.
function stripComments(markdown: string): string {
  let text = markdown;
  for (let previous = ''; previous !== text;) {
    previous = text;
    text = text.replace(/<!--[\s\S]*?-->/g, '');
  }
  return text;
}

function stripIgnored(markdown: string): string {
  return stripComments(markdown)
    .replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, '')
    .replace(CODE_SPAN, '');
}

function isSameRepo(owner: string, name: string, repo: Repo): boolean {
  return (
    owner.toLowerCase() === repo.owner.toLowerCase() &&
    name.toLowerCase() === repo.repo.toLowerCase()
  );
}

/** The issue operations releaseLocks needs, so tests can pass a fake. */
export interface LockClient {
  /** The issue's label names, or null if there's no such issue. */
  labels(issue: number): Promise<string[] | null>;
  removeLock(issue: number): Promise<void>;
}

export type ReleaseResult = 'released' | 'not locked' | 'not found';

/**
 * Removes the agent-working label from each issue that has it. Issues without
 * the label, and numbers that aren't issues, are left alone.
 */
export async function releaseLocks(
  issues: readonly number[],
  client: LockClient,
): Promise<Map<number, ReleaseResult>> {
  const results = new Map<number, ReleaseResult>();
  for (const issue of issues) {
    const labels = await client.labels(issue);
    if (labels === null) {
      results.set(issue, 'not found');
    } else if (!labels.includes(LOCK_LABEL)) {
      results.set(issue, 'not locked');
    } else {
      await client.removeLock(issue);
      results.set(issue, 'released');
    }
  }
  return results;
}
