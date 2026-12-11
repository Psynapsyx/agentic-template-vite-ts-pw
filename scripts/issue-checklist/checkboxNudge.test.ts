import { describe, expect, it } from 'vitest';
import {
  NUDGE_MARKER,
  formatNudgeComment,
  syncNudge,
  type CommentClient,
  type IssueComment,
} from './checkboxNudge.ts';

/** An in-memory comment list that records every change made to it. */
function fakeComments(initial: IssueComment[] = []) {
  const comments = [...initial];
  const calls: string[] = [];
  let nextId = 1000;
  const client: CommentClient = {
    list: () => Promise.resolve([...comments]),
    create: (body) => {
      calls.push('create');
      comments.push({ id: nextId++, body });
      return Promise.resolve();
    },
    update: (id, body) => {
      calls.push(`update ${id}`);
      const comment = comments.find((c) => c.id === id);
      if (comment) comment.body = body;
      return Promise.resolve();
    },
    remove: (id) => {
      calls.push(`remove ${id}`);
      comments.splice(
        comments.findIndex((c) => c.id === id),
        1,
      );
      return Promise.resolve();
    },
  };
  return { client, comments, calls };
}

const NO_CHECKBOXES = '### What needs doing\n\nSomething.\n\n- An optional idea';
const WITH_CHECKBOX = '### Done when\n\n- [ ] It works';
const OTHER = { id: 1, body: 'A comment from a person' };

describe('formatNudgeComment', () => {
  it('matches the agreed text', () => {
    expect(formatNudgeComment()).toBe(
      [
        '<!-- issue-checklist:no-checkboxes -->',
        'This issue has no checkboxes, so nothing can be checked when it is closed.',
        '',
        'When an issue is closed as completed, the issue checklist reopens it if any checkbox in its body is unticked: a checkbox means "required". Add the outcomes that mean this issue is done as checkboxes, for example:',
        '',
        '```markdown',
        '### Done when',
        '',
        '- [ ] <a concrete, checkable outcome>',
        '- [ ] <another one>',
        '```',
        '',
        'This comment is deleted once the issue has a checkbox.',
      ].join('\n'),
    );
  });

  it('starts with the hidden marker', () => {
    expect(formatNudgeComment().startsWith(NUDGE_MARKER)).toBe(true);
  });
});

describe('syncNudge', () => {
  it('posts the nudge when the body has no checkboxes', async () => {
    const { client, comments, calls } = fakeComments([OTHER]);

    expect(await syncNudge(NO_CHECKBOXES, client)).toBe('created');
    expect(calls).toEqual(['create']);
    expect(comments.map((c) => c.body)).toEqual([OTHER.body, formatNudgeComment()]);
  });

  it('posts the nudge when the body is empty', async () => {
    const { client } = fakeComments();

    expect(await syncNudge('', client)).toBe('created');
  });

  it('leaves an up-to-date nudge alone', async () => {
    const { client, calls } = fakeComments([OTHER, { id: 2, body: formatNudgeComment() }]);

    expect(await syncNudge(NO_CHECKBOXES, client)).toBe('unchanged');
    expect(calls).toEqual([]);
  });

  it('updates an out-of-date nudge instead of posting another', async () => {
    const { client, comments, calls } = fakeComments([
      { id: 2, body: `${NUDGE_MARKER}\nOld wording` },
    ]);

    expect(await syncNudge(NO_CHECKBOXES, client)).toBe('updated');
    expect(calls).toEqual(['update 2']);
    expect(comments).toEqual([{ id: 2, body: formatNudgeComment() }]);
  });

  it('deletes the nudge once the body has a checkbox', async () => {
    const { client, comments, calls } = fakeComments([
      OTHER,
      { id: 2, body: formatNudgeComment() },
    ]);

    expect(await syncNudge(WITH_CHECKBOX, client)).toBe('deleted');
    expect(calls).toEqual(['remove 2']);
    expect(comments).toEqual([OTHER]);
  });

  it('counts a ticked checkbox as a checkbox', async () => {
    const { client, calls } = fakeComments();

    expect(await syncNudge('- [x] Done already', client)).toBe('none');
    expect(calls).toEqual([]);
  });

  it('does nothing when the body has a checkbox and there is no nudge', async () => {
    const { client, calls } = fakeComments([OTHER]);

    expect(await syncNudge(WITH_CHECKBOX, client)).toBe('none');
    expect(calls).toEqual([]);
  });

  it('ignores comments that only mention the marker later on', async () => {
    const { client, calls } = fakeComments([
      { id: 3, body: `Quoting the bot: ${NUDGE_MARKER}` },
      { id: 4, body: null },
    ]);

    expect(await syncNudge(NO_CHECKBOXES, client)).toBe('created');
    expect(calls).toEqual(['create']);
  });
});
