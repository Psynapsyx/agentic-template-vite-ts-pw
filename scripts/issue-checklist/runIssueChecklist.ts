// What .github/workflows/issue-checklist.yml does for each issue event. The
// GitHub client is passed in, so the steps can be unit-tested with a fake.
//
// This module must stay free of Node APIs and dependencies: the workflow
// imports it directly with Node's built-in TypeScript type stripping.

import { formatHeadingFixComment, normalizeCriteriaHeadings } from './criteriaHeadings.ts';
import { findUncheckedCriteria, formatReopenComment } from './uncheckedCriteria.ts';

/** The calls this module makes, a subset of github-script's `github.rest.issues`. */
export interface IssuesApi {
  get(params: IssueRef): Promise<{ data: { body?: string | null } }>;
  update(params: IssueRef & { body?: string; state?: 'open' | 'closed' }): Promise<unknown>;
  createComment(params: IssueRef & { body: string }): Promise<unknown>;
}

export interface IssueRef {
  owner: string;
  repo: string;
  issue_number: number;
}

export interface ChecklistEvent {
  /** The `issues` event action, for example `opened`, `edited` or `closed`. */
  action: string;
  /** The issue's `state_reason`, for example `completed` or `not_planned`. */
  stateReason?: string | null;
}

export interface ChecklistDeps {
  issues: IssuesApi;
  issue: IssueRef;
  event: ChecklistEvent;
  /** Linked from the heading-fix comment. */
  readmeUrl: string;
  log: (message: string) => void;
}

export interface ChecklistOutcome {
  /** How many section titles were rewritten. */
  fixed: number;
  /** Unticked criteria that made the issue reopen; empty if it wasn't. */
  reopenedFor: string[];
}

/**
 * Re-fetches the issue, rewrites near-miss criteria headings (writing back
 * and commenting only if something changed), then, if the issue was just
 * closed as completed, reopens it when any criteria are unticked.
 *
 * The body is re-fetched rather than taken from the event payload, so an edit
 * made since the event isn't overwritten.
 */
export async function runIssueChecklist(deps: ChecklistDeps): Promise<ChecklistOutcome> {
  const { issues, issue, event, readmeUrl, log } = deps;
  const label = `#${issue.issue_number}`;

  const { data } = await issues.get(issue);
  const { body, changes } = normalizeCriteriaHeadings(data.body ?? '');

  if (changes.length > 0) {
    log(`${label}: reformatting ${changes.length} criteria section title(s).`);
    await issues.update({ ...issue, body });
    await issues.createComment({ ...issue, body: formatHeadingFixComment(changes, readmeUrl) });
  }

  const closedAsCompleted = event.action === 'closed' && event.stateReason === 'completed';
  if (!closedAsCompleted) {
    return { fixed: changes.length, reopenedFor: [] };
  }

  const unchecked = findUncheckedCriteria(body);
  if (unchecked.length === 0) {
    log(`${label}: all acceptance criteria ticked.`);
    return { fixed: changes.length, reopenedFor: [] };
  }

  log(`${label}: reopening, ${unchecked.length} unticked.`);
  await issues.update({ ...issue, state: 'open' });
  await issues.createComment({ ...issue, body: formatReopenComment(unchecked) });
  return { fixed: changes.length, reopenedFor: unchecked };
}
