// Checks that the task and story issue forms tell people, while they fill in
// the checklist field, that the issue-checklist workflow reads it (#117).
//
// Files are imported with Vite's ?raw suffix, not read with node:fs: scripts/
// is type-checked without Node's types (see git-commit.ts).
import { describe, expect, it } from 'vitest';
import taskForm from '../../.github/ISSUE_TEMPLATE/task.yml?raw';
import storyForm from '../../.github/ISSUE_TEMPLATE/story.yml?raw';
import readme from '../../README.md?raw';

/** Returns the `description:` line of the form field with the given label. */
function fieldDescription(form: string, label: string): string {
  const afterLabel = form.split(`label: ${label}\n`)[1] ?? '';
  const match = /^\s*description: (.*)$/m.exec(afterLabel);
  return match?.[1] ?? '';
}

describe('fieldDescription', () => {
  it('returns the description of the field with the given label', () => {
    const form = [
      '      label: First',
      '      description: Not this one',
      '      label: Second',
      '      description: This one',
    ].join('\n');

    expect(fieldDescription(form, 'Second')).toBe('This one');
  });

  it('returns an empty string when there is no such field', () => {
    expect(fieldDescription('label: Other\ndescription: x', 'Missing')).toBe('');
  });
});

describe.each([
  ['task.yml', taskForm, 'Done when'],
  ['story.yml', storyForm, 'Acceptance criteria'],
])('the checklist field in %s', (_file, form, label) => {
  const description = fieldDescription(form, label);

  it('says every checkbox must be ticked before the issue is closed', () => {
    expect(description).toContain('Every checkbox must be ticked before the issue is closed');
  });

  it('says optional items go in plain bullets', () => {
    expect(description).toContain('Put optional items in plain bullets');
  });

  it('links to the README section that explains the issue-checklist workflow', () => {
    expect(description).toMatch(/\]\(https:\/\/github\.com\/[^)]+#continuous-integration\)/);
  });

  it('is quoted, so the # in the link is not read as a YAML comment', () => {
    expect(description).toMatch(/^'.*'$/);
  });
});

describe('the README section the forms link to', () => {
  const section = (readme.split(/^## Continuous integration\s*$/m)[1] ?? '').split(/^## /m)[0];

  it('explains that the issue-checklist workflow checks every checkbox', () => {
    expect(section).toContain('issue-checklist.yml');
    expect(section).toContain('checks every checkbox');
  });
});
