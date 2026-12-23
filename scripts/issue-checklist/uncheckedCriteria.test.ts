import { describe, expect, it } from 'vitest';
import {
  findCheckboxes,
  findUncheckedCriteria,
  formatReopenComment,
  hasCheckboxes,
} from './uncheckedCriteria.ts';

describe('findUncheckedCriteria', () => {
  it('finds unticked checkboxes under a bold label, as in #60 when it was closed', () => {
    // #60's body nine seconds before it was closed as completed. The bold
    // label isn't a heading, so the heading-based check missed the last box.
    const body = [
      '**Problem:** release-please writes `.release-please-manifest.json` as compact JSON (`{".":"0.1.0"}`), which fails `npm run format:check` on the Release PR (#59, run 44401526848). Because `Lint, test and build` is a required check, the Release PR can\'t be merged.',
      '',
      '`CHANGELOG.md` is already in `.prettierignore` for the same reason; the manifest was missed because on `main` it is `{}`, which Prettier accepts.',
      '',
      '**Acceptance criteria:**',
      '',
      '- [x] `.release-please-manifest.json` is listed in `.prettierignore` alongside `CHANGELOG.md`',
      '- [x] `npm run format:check` passes on `main`',
      '- [ ] Re-running CI on the Release PR passes the "Check formatting" step',
      '',
    ].join('\n');

    expect(findUncheckedCriteria(body)).toEqual([
      'Re-running CI on the Release PR passes the "Check formatting" step',
    ]);
  });

  it('returns unticked checkboxes under any heading', () => {
    const body = [
      '### What needs doing',
      '',
      '- [ ] Under the first heading',
      '',
      '### Done when',
      '',
      '- [x] Done',
      '- [ ] Not done',
      '',
      '### Notes',
      '',
      '- [ ] Under notes',
    ].join('\n');

    expect(findUncheckedCriteria(body)).toEqual([
      'Under the first heading',
      'Not done',
      'Under notes',
    ]);
  });

  it('returns unticked checkboxes when there is no heading', () => {
    expect(findUncheckedCriteria('Some text.\n\n- [ ] One\n- [x] Two')).toEqual(['One']);
  });

  it('counts nested items and other list markers', () => {
    const body = '* [ ] Star\n+ [ ] Plus\n- [ ] Dash\n  - [ ] Nested\n    * [ ] Deeper';

    expect(findUncheckedCriteria(body)).toEqual(['Star', 'Plus', 'Dash', 'Nested', 'Deeper']);
  });

  it('treats [x] and [X] as ticked', () => {
    expect(findUncheckedCriteria('- [x] lower\n- [X] upper')).toEqual([]);
  });

  it('ignores plain bullets', () => {
    expect(findUncheckedCriteria('- Optional idea\n- [] Not a checkbox')).toEqual([]);
  });

  it('handles Windows line endings', () => {
    const body = '### Done when\r\n\r\n- [ ] One\r\n- [x] Two\r\n';

    expect(findUncheckedCriteria(body)).toEqual(['One']);
  });

  it('ignores checkboxes in backtick code blocks', () => {
    const body = ['```markdown', '- [ ] Example', '```', '- [ ] Real'].join('\n');

    expect(findUncheckedCriteria(body)).toEqual(['Real']);
  });

  it('ignores checkboxes in tilde code blocks', () => {
    const body = ['~~~', '- [ ] Example', '~~~', '- [ ] Real'].join('\n');

    expect(findUncheckedCriteria(body)).toEqual(['Real']);
  });

  it('only closes a code block with a matching fence', () => {
    const body = [
      '````',
      '```',
      '- [ ] Still code',
      '~~~~',
      '- [ ] Still code too',
      '````',
      '- [ ] Real',
    ].join('\n');

    expect(findUncheckedCriteria(body)).toEqual(['Real']);
  });

  it('ignores checkboxes in indented code blocks inside list items', () => {
    const body = ['- Example:', '  ```', '  - [ ] Example', '  ```', '- [ ] Real'].join('\n');

    expect(findUncheckedCriteria(body)).toEqual(['Real']);
  });

  it('ignores checkboxes in a one-line HTML comment', () => {
    const body = '<!-- - [ ] Hidden -->\n- [ ] Visible <!-- with a note -->';

    expect(findUncheckedCriteria(body)).toEqual(['Visible']);
  });

  it('ignores checkboxes in a multi-line HTML comment', () => {
    const body = ['<!--', '- [ ] Hidden', '- [ ] Also hidden', '-->', '- [ ] Visible'].join('\n');

    expect(findUncheckedCriteria(body)).toEqual(['Visible']);
  });

  it('reads text after a comment closes on the same line', () => {
    const body = '<!-- note\nmore -->- [ ] After\n<!-- a --> <!-- b\n- [ ] Hidden\n-->';

    expect(findUncheckedCriteria(body)).toEqual(['After']);
  });

  it('does not treat an unclosed comment opener in inline code as a comment', () => {
    const body = 'The text becomes `<!--`.\n\n- [x] Done\n- [ ] Not done';

    expect(findCheckboxes(body)).toEqual([
      { text: 'Done', ticked: true },
      { text: 'Not done', ticked: false },
    ]);
  });

  it('still opens a comment after an inline code span on the same line', () => {
    const body = '`code` <!--\n- [ ] Hidden\n-->\n- [ ] Visible';

    expect(findUncheckedCriteria(body)).toEqual(['Visible']);
  });

  it('returns nothing for an empty body', () => {
    expect(findUncheckedCriteria('')).toEqual([]);
  });
});

describe('hasCheckboxes', () => {
  it('is true when there are unticked checkboxes', () => {
    expect(hasCheckboxes('### Done when\n\n- [ ] One')).toBe(true);
  });

  it('is true when every checkbox is ticked', () => {
    expect(hasCheckboxes('- [x] lower\n- [X] upper')).toBe(true);
  });

  it('is false when the only checkboxes are in a code block or HTML comment', () => {
    const body = ['```', '- [ ] Example', '```', '<!-- - [ ] Hidden -->', 'Text.'].join('\n');

    expect(hasCheckboxes(body)).toBe(false);
  });

  it('is false for prose and plain bullets', () => {
    expect(hasCheckboxes('### Done when\n\nIt works.\n\n- A plain bullet\n- [] Not a box')).toBe(
      false,
    );
  });

  it('is false for an empty body', () => {
    expect(hasCheckboxes('')).toBe(false);
  });
});

describe('findCheckboxes', () => {
  it('returns every checkbox in order, with whether it is ticked', () => {
    expect(findCheckboxes('- [ ] One\n- [x] Two\n  * [X] Three')).toEqual([
      { text: 'One', ticked: false },
      { text: 'Two', ticked: true },
      { text: 'Three', ticked: true },
    ]);
  });
});

describe('formatReopenComment', () => {
  it('lists each unticked item as a checkbox', () => {
    const comment = formatReopenComment(['First', 'Second']);

    expect(comment).toMatch(/^Reopened because some checkboxes/);
    expect(comment).toContain('- [ ] First\n- [ ] Second');
  });

  it('explains how to mark items as optional', () => {
    const comment = formatReopenComment(['First']);

    expect(comment).toContain('Every checkbox in an issue counts as required.');
    expect(comment).toContain('make it a plain bullet, or move it to a comment on the issue');
  });
});
