import { describe, expect, it } from 'vitest';
import { LOCK_LABEL, findLinkedIssues, releaseLocks, type LockClient } from './releaseLocks.ts';

const REPO = { owner: 'Psynapsyx', repo: 'agentic-template-vite-ts-pw' };

function pr(body: string, headRef = 'no-number', title = 'feat: something') {
  return { title, body, headRef };
}

describe('findLinkedIssues', () => {
  it('finds the issue the body closes', () => {
    expect(findLinkedIssues(pr('Closes #105'), REPO)).toEqual([105]);
  });

  it.each([
    ['close #1'],
    ['closes #1'],
    ['Closed #1'],
    ['fix #1'],
    ['FIXES #1'],
    ['fixed #1'],
    ['resolve #1'],
    ['resolves #1'],
    ['Resolved #1'],
    ['Closes: #1'],
  ])('accepts the closing keyword in "%s"', (body) => {
    expect(findLinkedIssues(pr(body), REPO)).toEqual([1]);
  });

  it('finds every issue the body closes, sorted and without duplicates', () => {
    expect(findLinkedIssues(pr('Closes #20, fixes #3 and closes #20 again.'), REPO)).toEqual([
      3, 20,
    ]);
  });

  it('ignores issues mentioned without a closing keyword', () => {
    expect(findLinkedIssues(pr('Follow-up: #13. See also #14.'), REPO)).toEqual([]);
  });

  it('ignores closing keywords inside other words', () => {
    expect(findLinkedIssues(pr('This prefixes #13 and encloses #14.'), REPO)).toEqual([]);
  });

  it('accepts owner/repo#N and issue URLs for this repo, in any case', () => {
    const body = [
      'Closes psynapsyx/Agentic-Template-Vite-TS-PW#7',
      'Fixes https://github.com/Psynapsyx/agentic-template-vite-ts-pw/issues/8',
    ].join('\n');
    expect(findLinkedIssues(pr(body), REPO)).toEqual([7, 8]);
  });

  it('ignores issues in other repos', () => {
    const body = [
      'Closes someone/else#7',
      'Fixes https://github.com/someone/else/issues/8',
      'Resolves Psynapsyx/char-name-gen#9',
    ].join('\n');
    expect(findLinkedIssues(pr(body), REPO)).toEqual([]);
  });

  it('ignores closing keywords in HTML comments and fenced code blocks', () => {
    const body = [
      '<!-- Closes #1 -->',
      '```markdown',
      'Closes #2',
      '```',
      '~~~',
      'Fixes #3',
      '~~~',
      'Closes #4',
    ].join('\n');
    expect(findLinkedIssues(pr(body), REPO)).toEqual([4]);
  });

  it('ignores closing keywords in HTML comments with a nested comment marker', () => {
    const body = ['<!<!-- x -->-- Closes #6 -->', 'Closes #7'].join('\n');
    expect(findLinkedIssues(pr(body), REPO)).toEqual([7]);
  });

  it('ignores closing keywords in inline code spans', () => {
    const body = 'The parser reads lines like `Closes #12` and `fixes: #13`. Closes #105';
    expect(findLinkedIssues(pr(body), REPO)).toEqual([105]);
  });

  it('ignores closing keywords in code spans opened with several backticks', () => {
    const body = [
      'Write it as `` `Closes #12` `` in the body.',
      'Or as ``` ``Fixes #13`` ```.',
      'Closes #105',
    ].join('\n');
    expect(findLinkedIssues(pr(body), REPO)).toEqual([105]);
  });

  it('ignores closing keywords in a code span that wraps onto the next line', () => {
    const body = 'See `Closes\n#12` in the docs. Closes #105';
    expect(findLinkedIssues(pr(body), REPO)).toEqual([105]);
  });

  it('reads closing keywords after an unmatched backtick', () => {
    expect(findLinkedIssues(pr('A stray ` backtick.\n\nCloses #105'), REPO)).toEqual([105]);
  });

  it('reads closing keywords between code spans', () => {
    expect(findLinkedIssues(pr('`a` Closes #105 `b`'), REPO)).toEqual([105]);
  });

  it('finds the issue in a <type>/<number>-<slug> branch name', () => {
    expect(findLinkedIssues(pr('', 'feat/105-lock-until-pr-closed'), REPO)).toEqual([105]);
  });

  it('ignores branch names without an issue number', () => {
    expect(findLinkedIssues(pr('', 'release-please--branches--main'), REPO)).toEqual([]);
    expect(findLinkedIssues(pr('', 'feat/search-box-2'), REPO)).toEqual([]);
  });

  it('finds the issue at the end of a Conventional Commit title', () => {
    expect(findLinkedIssues(pr('', 'x', 'feat: add search box (#12)'), REPO)).toEqual([12]);
  });

  it('ignores an issue in the middle of the title', () => {
    expect(findLinkedIssues(pr('', 'x', 'fix: undo (#12) partly'), REPO)).toEqual([]);
  });

  it('combines the body, branch and title', () => {
    expect(findLinkedIssues(pr('Closes #12', 'feat/12-x', 'feat: y (#11)'), REPO)).toEqual([
      11, 12,
    ]);
  });

  it('copes with a missing body', () => {
    expect(
      findLinkedIssues({ title: 't', body: null, headRef: 'chore/4-setup-vitest' }, REPO),
    ).toEqual([4]);
  });

  it('ignores issue number 0', () => {
    expect(findLinkedIssues(pr('Closes #0', 'feat/0-x'), REPO)).toEqual([]);
  });
});

/** In-memory issues and their labels, recording every lock removed. */
function fakeIssues(labelsByIssue: Record<number, string[]>) {
  const removed: number[] = [];
  const client: LockClient = {
    labels: (issue) => Promise.resolve(labelsByIssue[issue] ?? null),
    removeLock: (issue) => {
      removed.push(issue);
      return Promise.resolve();
    },
  };
  return { client, removed };
}

describe('releaseLocks', () => {
  it('uses the agent-working label', () => {
    expect(LOCK_LABEL).toBe('agent-working');
  });

  it('removes the lock from a locked issue', async () => {
    const { client, removed } = fakeIssues({ 5: ['agent-ready', 'agent-working'] });
    const results = await releaseLocks([5], client);
    expect(removed).toEqual([5]);
    expect(results.get(5)).toBe('released');
  });

  it('leaves an issue without the lock alone', async () => {
    const { client, removed } = fakeIssues({ 5: ['agent-ready'] });
    const results = await releaseLocks([5], client);
    expect(removed).toEqual([]);
    expect(results.get(5)).toBe('not locked');
  });

  it('skips a number that is not an issue', async () => {
    const { client, removed } = fakeIssues({});
    const results = await releaseLocks([404], client);
    expect(removed).toEqual([]);
    expect(results.get(404)).toBe('not found');
  });

  it('handles each issue on its own', async () => {
    const { client, removed } = fakeIssues({ 1: ['agent-working'], 2: [], 3: ['agent-working'] });
    const results = await releaseLocks([1, 2, 3, 4], client);
    expect(removed).toEqual([1, 3]);
    expect([...results]).toEqual([
      [1, 'released'],
      [2, 'not locked'],
      [3, 'released'],
      [4, 'not found'],
    ]);
  });

  it('does nothing for no issues', async () => {
    const { client, removed } = fakeIssues({ 1: ['agent-working'] });
    expect((await releaseLocks([], client)).size).toBe(0);
    expect(removed).toEqual([]);
  });
});
