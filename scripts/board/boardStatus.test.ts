import { describe, expect, it } from 'vitest';
import { IN_REVIEW, moveToStatus, parseBoard, type GraphQL } from './boardStatus.ts';

describe('parseBoard', () => {
  it('reads a user board from the Board line', () => {
    const text = '- Board: https://github.com/users/Psynapsyx/projects/1 (`/work-issue` reads it)';
    expect(parseBoard(text)).toEqual({ kind: 'users', owner: 'Psynapsyx', number: 1 });
  });

  it('reads an organisation board', () => {
    expect(parseBoard('Board: https://github.com/orgs/acme/projects/12')).toEqual({
      kind: 'orgs',
      owner: 'acme',
      number: 12,
    });
  });

  it('returns null when there is no board link', () => {
    expect(parseBoard('Board: <!-- TODO -->\nhttps://github.com/users/x/projects/1')).toBeNull();
  });
});

describe('moveToStatus', () => {
  const board = { kind: 'users', owner: 'me', number: 1 } as const;
  const project = {
    owner: {
      projectV2: {
        id: 'P',
        field: {
          id: 'F',
          options: [
            { id: 'o1', name: 'In progress' },
            { id: 'o2', name: 'In review' },
          ],
        },
      },
    },
  };

  function fake() {
    const calls: Array<{ query: string; variables: Record<string, unknown> }> = [];
    const graphql: GraphQL = async (query, variables) => {
      calls.push({ query, variables });
      if (query.includes('projectV2(number')) return project;
      if (query.includes('addProjectV2ItemById'))
        return { addProjectV2ItemById: { item: { id: 'I' } } };
      return {};
    };
    return { calls, graphql };
  }

  it('adds the item, then sets the option that has the status name', async () => {
    const { calls, graphql } = fake();
    await moveToStatus(graphql, board, 'ISSUE_NODE', IN_REVIEW);
    expect(calls[1].variables).toEqual({ project: 'P', content: 'ISSUE_NODE' });
    expect(calls[2].variables).toEqual({ project: 'P', item: 'I', field: 'F', option: 'o2' });
  });

  it('looks a user board up as a user and an org board as an organization', async () => {
    const { calls, graphql } = fake();
    await moveToStatus(graphql, board, 'N', IN_REVIEW);
    expect(calls[0].query).toContain('user(login');
    const orgCalls = fake();
    await moveToStatus(orgCalls.graphql, { ...board, kind: 'orgs' }, 'N', IN_REVIEW);
    expect(orgCalls.calls[0].query).toContain('organization(login');
  });

  it('names the options the board has when the status is missing', async () => {
    const { graphql } = fake();
    await expect(moveToStatus(graphql, board, 'N', 'Doing')).rejects.toThrow(
      'no "Doing" option (it has: In progress, In review)',
    );
  });

  it('fails when the board is not found', async () => {
    const graphql: GraphQL = async () => ({ owner: { projectV2: null } });
    await expect(moveToStatus(graphql, board, 'N', IN_REVIEW)).rejects.toThrow('not found');
  });
});
