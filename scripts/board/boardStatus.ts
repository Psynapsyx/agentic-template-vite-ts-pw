// Moves an issue on the project board, for .github/workflows/board-status.yml.
// /work-issue used to do this with `gh project`, which uses GraphQL, and cloud
// agent sessions can't call GraphQL. A workflow can, so it does the moves:
//
// - an issue gets the agent-working label: "In progress";
// - a PR that closes an issue is opened or marked ready: "In review".
//
// This module must stay free of Node APIs and dependencies: the workflow
// imports it directly with Node's built-in TypeScript type stripping.

/** The status an issue moves to when an agent takes it. */
export const IN_PROGRESS = 'In progress';
/** The status an issue moves to when a PR for it is open. */
export const IN_REVIEW = 'In review';

/** A project board, as in the "Board:" link in CLAUDE.md. */
export interface Board {
  /** `users` for a user-owned board, `orgs` for an organisation's. */
  kind: 'users' | 'orgs';
  owner: string;
  number: number;
}

/**
 * Reads the board from the first https://github.com/users/<owner>/projects/<n>
 * (or /orgs/) link on CLAUDE.md's "Board:" line. Returns null if there is none.
 */
export function parseBoard(claudeMd: string): Board | null {
  const line = claudeMd.split(/\r?\n/).find((l) => /\bBoard\b/.test(l) && l.includes('/projects/'));
  const match =
    line && /https:\/\/github\.com\/(users|orgs)\/([\w.-]+)\/projects\/(\d+)/.exec(line);
  if (!match) return null;
  return { kind: match[1] as Board['kind'], owner: match[2], number: Number(match[3]) };
}

/** Sends one GraphQL request and returns its `data`. Throws on errors. */
export type GraphQL = (query: string, variables: Record<string, unknown>) => Promise<BoardData>;

/** The parts of GraphQL's answers this module reads. */
export interface BoardData {
  owner?: {
    projectV2?: {
      id: string;
      field?: { id: string; options?: Array<{ id: string; name: string }> } | null;
      /** A date field looked up by name, as in startDate.ts. */
      dateField?: { id: string } | null;
    } | null;
  } | null;
  addProjectV2ItemById?: { item: { id: string } };
  /** A board item, with the value of one field on it. */
  node?: { fieldValueByName?: { date?: string | null } | null } | null;
}

const FIND_PROJECT = (kind: Board['kind']) => `
  query($owner: String!, $number: Int!) {
    owner: ${kind === 'users' ? 'user' : 'organization'}(login: $owner) {
      projectV2(number: $number) {
        id
        field(name: "Status") {
          ... on ProjectV2SingleSelectField { id options { id name } }
        }
      }
    }
  }`;

const ADD_ITEM = `
  mutation($project: ID!, $content: ID!) {
    addProjectV2ItemById(input: { projectId: $project, contentId: $content }) { item { id } }
  }`;

const SET_STATUS = `
  mutation($project: ID!, $item: ID!, $field: ID!, $option: String!) {
    updateProjectV2ItemFieldValue(input: {
      projectId: $project, itemId: $item, fieldId: $field,
      value: { singleSelectOptionId: $option }
    }) { projectV2Item { id } }
  }`;

/**
 * Puts the issue or PR with GraphQL node id `contentId` on the board, if it
 * isn't there yet, and sets its Status to `status`. Looks every ID up by name
 * each time. Throws if the board, the Status field or the option is missing.
 */
export async function moveToStatus(
  graphql: GraphQL,
  board: Board,
  contentId: string,
  status: string,
): Promise<void> {
  const found = await graphql(FIND_PROJECT(board.kind), {
    owner: board.owner,
    number: board.number,
  });
  const project = found.owner?.projectV2;
  if (!project)
    throw new Error(`Board ${board.kind}/${board.owner}/projects/${board.number} not found.`);
  const field = project.field;
  const options = field?.options;
  if (!field || !options) throw new Error('The board has no single-select "Status" field.');
  const option = options.find((o) => o.name === status);
  if (!option) {
    const names = options.map((o) => o.name).join(', ');
    throw new Error(`The Status field has no "${status}" option (it has: ${names}).`);
  }

  // Adding an item that is already on the board returns the existing item.
  const added = await graphql(ADD_ITEM, { project: project.id, content: contentId });
  const item = added.addProjectV2ItemById?.item.id;
  if (!item) throw new Error('GitHub did not return the board item.');
  await graphql(SET_STATUS, { project: project.id, item, field: field.id, option: option.id });
}
