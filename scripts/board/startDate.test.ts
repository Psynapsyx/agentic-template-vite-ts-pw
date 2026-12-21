import { describe, expect, it } from 'vitest';
import type { GraphQL } from './boardStatus.ts';
import {
  backfillDate,
  earliestBoardDate,
  issueFromBranch,
  setStartDateIfEmpty,
  toBoardDate,
} from './startDate.ts';

describe('toBoardDate', () => {
  it('formats a date as YYYY-MM-DD in UTC', () => {
    expect(toBoardDate(new Date('2026-12-16T23:59:59-06:00'))).toBe('2026-12-17');
  });
});

describe('issueFromBranch', () => {
  it.each([
    ['feat/12-search-box', 12],
    ['fix/31-empty-list-crash', 31],
    ['spike/9-storage-options', 9],
    ['docs/7-readme', 7],
    ['chore/4-setup-vitest', 4],
  ])('reads the issue number from %s', (branch, issue) => {
    expect(issueFromBranch(branch)).toBe(issue);
  });

  it.each([
    'main',
    'claude/project-thread-abc',
    'feat/search-box',
    'feat/12',
    'feat/x12-a',
    'release-please--branches--main',
  ])('returns null for %s', (branch) => {
    expect(issueFromBranch(branch)).toBeNull();
  });

  it('ignores a type that AGENTS.md does not name', () => {
    expect(issueFromBranch('wip/12-thing')).toBeNull();
  });
});

describe('earliestBoardDate', () => {
  it('returns the earliest timestamp as a date', () => {
    expect(
      earliestBoardDate(['2026-12-03T10:00:00Z', '2026-12-01T23:30:00Z', '2026-12-02T00:00:00Z']),
    ).toBe('2026-12-01');
  });

  it('returns null for no timestamps, or ones that are not dates', () => {
    expect(earliestBoardDate([])).toBeNull();
    expect(earliestBoardDate(['soon'])).toBeNull();
  });
});

describe('backfillDate', () => {
  it('uses the earliest commit of the PRs that closed the issue', () => {
    expect(
      backfillDate(['2026-12-05T10:00:00Z', '2026-12-04T10:00:00Z'], '2026-12-01T10:00:00Z'),
    ).toBe('2026-12-04');
  });

  it('falls back to the date the issue was opened', () => {
    expect(backfillDate([], '2026-12-01T10:00:00Z')).toBe('2026-12-01');
  });
});

describe('setStartDateIfEmpty', () => {
  const board = { kind: 'users', owner: 'me', number: 1 } as const;

  function fake(existing: string | null, dateField: { id: string } | null = { id: 'F' }) {
    const calls: Array<{ query: string; variables: Record<string, unknown> }> = [];
    const graphql: GraphQL = async (query, variables) => {
      calls.push({ query, variables });
      if (query.includes('projectV2(number'))
        return { owner: { projectV2: { id: 'P', dateField } } };
      if (query.includes('addProjectV2ItemById'))
        return { addProjectV2ItemById: { item: { id: 'I' } } };
      if (query.includes('fieldValueByName'))
        return { node: { fieldValueByName: existing ? { date: existing } : null } };
      return {};
    };
    return { calls, graphql };
  }

  it('sets the date when the field is empty', async () => {
    const { calls, graphql } = fake(null);
    await expect(setStartDateIfEmpty(graphql, board, 'ISSUE', '2026-12-17')).resolves.toBe(true);
    expect(calls.at(-1)?.variables).toEqual({
      project: 'P',
      item: 'I',
      field: 'F',
      date: '2026-12-17',
    });
  });

  it('never overwrites a date that is already set', async () => {
    const { calls, graphql } = fake('2026-12-01');
    await expect(setStartDateIfEmpty(graphql, board, 'ISSUE', '2026-12-17')).resolves.toBe(false);
    expect(calls.some((c) => c.query.includes('updateProjectV2ItemFieldValue'))).toBe(false);
  });

  it('looks an organisation board up as an organization', async () => {
    const { calls, graphql } = fake(null);
    await setStartDateIfEmpty(graphql, { ...board, kind: 'orgs' }, 'ISSUE', '2026-12-17');
    expect(calls[0].query).toContain('organization(login');
  });

  it('fails when the board has no Start date field', async () => {
    const { graphql } = fake(null, null);
    await expect(setStartDateIfEmpty(graphql, board, 'ISSUE', '2026-12-17')).rejects.toThrow(
      'no "Start date" date field',
    );
  });

  it('fails when the board is not found', async () => {
    const graphql: GraphQL = async () => ({ owner: { projectV2: null } });
    await expect(setStartDateIfEmpty(graphql, board, 'ISSUE', '2026-12-17')).rejects.toThrow(
      'not found',
    );
  });
});
