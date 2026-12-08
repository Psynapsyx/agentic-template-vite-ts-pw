// Nudges issues that have no checkboxes. When an issue is closed as completed,
// the issue checklist only checks its checkboxes, so an issue with none is
// never checked. GitHub can't block such an issue from being created, so
// .github/workflows/issue-checklist.yml posts one comment on it instead, keeps
// it up to date, and deletes it once the issue has a checkbox.
//
// This module must stay free of Node APIs and dependencies: the workflow
// imports it directly with Node's built-in TypeScript type stripping.

import { hasCheckboxes } from './uncheckedCriteria.ts';

/** Hidden marker that identifies the nudge among an issue's comments. */
export const NUDGE_MARKER = '<!-- issue-checklist:no-checkboxes -->';

/** Builds the comment posted on an issue with no checkboxes. */
export function formatNudgeComment(): string {
  return [
    NUDGE_MARKER,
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
  ].join('\n');
}

/** An existing comment on the issue. */
export interface IssueComment {
  id: number;
  body?: string | null;
}

/** The comment operations syncNudge needs, so tests can pass a fake. */
export interface CommentClient {
  list(): Promise<IssueComment[]>;
  create(body: string): Promise<void>;
  update(id: number, body: string): Promise<void>;
  remove(id: number): Promise<void>;
}

export type NudgeResult = 'created' | 'updated' | 'unchanged' | 'deleted' | 'none';

/**
 * Makes the issue's nudge comment match its body: posts the nudge if the body
 * has no checkboxes, updates it if its text is out of date, and deletes it
 * once the body has a checkbox. Other comments are never touched.
 */
export async function syncNudge(issueBody: string, comments: CommentClient): Promise<NudgeResult> {
  const existing = (await comments.list()).find((comment) =>
    comment.body?.startsWith(NUDGE_MARKER),
  );

  if (hasCheckboxes(issueBody)) {
    if (!existing) return 'none';
    await comments.remove(existing.id);
    return 'deleted';
  }

  const nudge = formatNudgeComment();
  if (!existing) {
    await comments.create(nudge);
    return 'created';
  }
  if (existing.body === nudge) return 'unchanged';
  await comments.update(existing.id, nudge);
  return 'updated';
}
