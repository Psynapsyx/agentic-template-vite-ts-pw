// Sets the board's "Start date" field, for .github/workflows/board-status.yml
// and start-date.yml. The date is when work on an issue started, so it is
// only ever set when it's empty: a later move or push never overwrites it.
//
// Like boardStatus.ts, this module must stay free of Node APIs and
// dependencies: the workflows import it directly with Node's built-in
// TypeScript type stripping.

import type { Board, GraphQL } from './boardStatus.ts';

/** The name of the board's date field for when work started. */
export const START_DATE_FIELD = 'Start date';

/** A date as the board stores it: `YYYY-MM-DD`, in UTC. */
export function toBoardDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

const BRANCH = /^(?:feat|fix|test|refactor|docs|chore|ci|spike)\/(\d+)-[\w.-]+$/;

/**
 * The issue number in a branch named `<type>/<issue number>-<slug>`, as
 * AGENTS.md names them, or null for any other branch (such as `main`).
 */
export function issueFromBranch(branch: string): number | null {
  const match = BRANCH.exec(branch);
  return match ? Number(match[1]) : null;
}

/**
 * The earliest of some ISO 8601 timestamps as a board date, or null if there
 * are none. The backfill uses it for a PR's commit dates.
 */
export function earliestBoardDate(timestamps: string[]): string | null {
  const times = timestamps.map((t) => Date.parse(t)).filter((t) => !Number.isNaN(t));
  return times.length === 0 ? null : toBoardDate(new Date(Math.min(...times)));
}

/**
 * The Start date for a closed issue the board doesn't have one for: the date of
 * the earliest commit in the PRs that closed it, or the date the issue was
 * opened when no PR did. Returns null if neither is a date.
 */
export function backfillDate(prCommitDates: string[], issueCreatedAt: string): string | null {
  return earliestBoardDate(prCommitDates) ?? earliestBoardDate([issueCreatedAt]);
}

const FIND_DATE_FIELD = (kind: Board['kind']) => `
  query($owner: String!, $number: Int!, $name: String!) {
    owner: ${kind === 'users' ? 'user' : 'organization'}(login: $owner) {
      projectV2(number: $number) {
        id
        dateField: field(name: $name) {
          ... on ProjectV2Field { id dataType }
        }
      }
    }
  }`;

const ADD_ITEM = `
  mutation($project: ID!, $content: ID!) {
    addProjectV2ItemById(input: { projectId: $project, contentId: $content }) { item { id } }
  }`;

const READ_DATE = `
  query($item: ID!, $name: String!) {
    node(id: $item) {
      ... on ProjectV2Item {
        fieldValueByName(name: $name) { ... on ProjectV2ItemFieldDateValue { date } }
      }
    }
  }`;

const SET_DATE = `
  mutation($project: ID!, $item: ID!, $field: ID!, $date: Date!) {
    updateProjectV2ItemFieldValue(input: {
      projectId: $project, itemId: $item, fieldId: $field, value: { date: $date }
    }) { projectV2Item { id } }
  }`;

/**
 * Puts the issue with GraphQL node id `contentId` on the board, if it isn't
 * there yet, and sets its Start date to `date` (`YYYY-MM-DD`) unless it
 * already has one. Returns true if it set the date. Throws if the board or
 * the "Start date" field is missing.
 */
export async function setStartDateIfEmpty(
  graphql: GraphQL,
  board: Board,
  contentId: string,
  date: string,
): Promise<boolean> {
  const found = await graphql(FIND_DATE_FIELD(board.kind), {
    owner: board.owner,
    number: board.number,
    name: START_DATE_FIELD,
  });
  const project = found.owner?.projectV2;
  if (!project)
    throw new Error(`Board ${board.kind}/${board.owner}/projects/${board.number} not found.`);
  if (!project.dateField) throw new Error(`The board has no "${START_DATE_FIELD}" date field.`);

  // Adding an item that is already on the board returns the existing item.
  const added = await graphql(ADD_ITEM, { project: project.id, content: contentId });
  const item = added.addProjectV2ItemById?.item.id;
  if (!item) throw new Error('GitHub did not return the board item.');

  const current = await graphql(READ_DATE, { item, name: START_DATE_FIELD });
  if (current.node?.fieldValueByName?.date) return false;

  await graphql(SET_DATE, { project: project.id, item, field: project.dateField.id, date });
  return true;
}
