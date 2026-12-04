import { describe, expect, it } from 'vitest';
import {
  runIssueChecklist,
  type ChecklistEvent,
  type IssueRef,
  type IssuesApi,
} from './runIssueChecklist.ts';
import { ISSUE_60_BODY } from './testFixtures.ts';

const ISSUE: IssueRef = { owner: 'owner', repo: 'repo', issue_number: 60 };
const README = 'https://github.com/owner/repo/blob/main/README.md#issue-checklist';

type Call = { kind: 'update'; body?: string; state?: string } | { kind: 'comment'; body: string };

/** A fake `github.rest.issues` that serves `body` and records writes. */
function fakeIssues(body: string | null): { issues: IssuesApi; calls: Call[] } {
  const calls: Call[] = [];
  const issues: IssuesApi = {
    get: async () => ({ data: { body } }),
    update: async ({ body: newBody, state }) => {
      calls.push({ kind: 'update', body: newBody, state });
    },
    createComment: async ({ body: comment }) => {
      calls.push({ kind: 'comment', body: comment });
    },
  };
  return { issues, calls };
}

function run(body: string | null, event: ChecklistEvent) {
  const fake = fakeIssues(body);
  const outcome = runIssueChecklist({
    issues: fake.issues,
    issue: ISSUE,
    event,
    readmeUrl: README,
    log: () => {},
  });
  return outcome.then((result) => ({ ...result, calls: fake.calls }));
}

const OPENED: ChecklistEvent = { action: 'opened' };
const EDITED: ChecklistEvent = { action: 'edited' };
const COMPLETED: ChecklistEvent = { action: 'closed', stateReason: 'completed' };
const NOT_PLANNED: ChecklistEvent = { action: 'closed', stateReason: 'not_planned' };

describe('runIssueChecklist', () => {
  it.each([OPENED, EDITED])('writes the fixed body back and comments on $action', async (event) => {
    const { calls, fixed } = await run('**Done when:**\n\n- [ ] One', event);

    expect(fixed).toBe(1);
    expect(calls).toEqual([
      { kind: 'update', body: '### Done when\n\n- [ ] One', state: undefined },
      { kind: 'comment', body: expect.stringContaining('+ ### Done when') },
    ]);
    expect((calls[1] as { body: string }).body).toContain(`(${README})`);
  });

  it.each([OPENED, EDITED, NOT_PLANNED])(
    'makes no calls on $action when nothing needs fixing',
    async (event) => {
      const { calls } = await run('### Done when\n\n- [ ] One', event);

      expect(calls).toEqual([]);
    },
  );

  it('works on the re-fetched body, not the event payload', async () => {
    const fake = fakeIssues('**AC:**\n\nEdited since the event.');
    const get = fake.issues.get;
    const requested: IssueRef[] = [];
    fake.issues.get = async (params) => {
      requested.push(params);
      return get(params);
    };

    await runIssueChecklist({
      issues: fake.issues,
      issue: ISSUE,
      event: EDITED,
      readmeUrl: README,
      log: () => {},
    });

    expect(requested).toEqual([ISSUE]);
    expect(fake.calls[0]).toEqual({
      kind: 'update',
      body: '### Acceptance criteria\n\nEdited since the event.',
      state: undefined,
    });
  });

  it('treats a missing body as empty', async () => {
    const { calls } = await run(null, COMPLETED);

    expect(calls).toEqual([]);
  });

  it('fixes the headings of a #60-style issue before reopening it', async () => {
    const { calls, fixed, reopenedFor } = await run(ISSUE_60_BODY, COMPLETED);

    expect(fixed).toBe(1);
    expect(reopenedFor).toEqual([
      'Re-running CI on the Release PR passes the "Check formatting" step',
    ]);
    expect(calls.map((call) => call.kind)).toEqual(['update', 'comment', 'update', 'comment']);
    expect(calls[0]).toMatchObject({
      body: expect.stringContaining('\n### Acceptance criteria\n'),
    });
    expect(calls[2]).toEqual({ kind: 'update', body: undefined, state: 'open' });
    expect(calls[3]).toMatchObject({ body: expect.stringMatching(/^Reopened because/) });
  });

  it('reopens without rewriting when the headings are already right', async () => {
    const { calls } = await run('### Done when\n\n- [x] One\n- [ ] Two', COMPLETED);

    expect(calls).toEqual([
      { kind: 'update', body: undefined, state: 'open' },
      { kind: 'comment', body: expect.stringContaining('- [ ] Two') },
    ]);
  });

  it('leaves a completed issue closed when every criterion is ticked', async () => {
    const { calls, reopenedFor } = await run('**Done when:**\n\n- [x] One', COMPLETED);

    expect(reopenedFor).toEqual([]);
    expect(calls.map((call) => call.kind)).toEqual(['update', 'comment']);
    expect(calls.some((call) => call.kind === 'update' && call.state === 'open')).toBe(false);
  });

  it('fixes but never reopens an issue closed as not planned', async () => {
    const { calls, reopenedFor } = await run('**Done when:**\n\n- [ ] One', NOT_PLANNED);

    expect(reopenedFor).toEqual([]);
    expect(calls.map((call) => call.kind)).toEqual(['update', 'comment']);
  });
});
