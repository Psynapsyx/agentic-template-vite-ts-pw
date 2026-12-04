import { describe, expect, it } from 'vitest';
import { formatHeadingFixComment, normalizeCriteriaHeadings } from './criteriaHeadings.ts';
import { ISSUE_60_BODY } from './testFixtures.ts';
import { findUncheckedCriteria } from './uncheckedCriteria.ts';

/** Normalizes `body` and returns just the rewritten body. */
function fixed(body: string): string {
  return normalizeCriteriaHeadings(body).body;
}

describe('normalizeCriteriaHeadings', () => {
  describe('aliases', () => {
    it.each([
      ['Acceptance criteria', 'Acceptance criteria'],
      ['Acceptance criterion', 'Acceptance criteria'],
      ['AC', 'Acceptance criteria'],
      ['Done when', 'Done when'],
      ['Expected output', 'Expected output'],
      ['EO', 'Expected output'],
    ])('rewrites "%s" to "%s"', (alias, name) => {
      for (const written of [
        alias,
        `${alias}:`,
        `**${alias}**`,
        `**${alias}:**`,
        `**${alias}**:`,
        `__${alias}__`,
        `*${alias}*`,
        `_${alias}:_`,
        `***${alias}:***`,
        alias.toUpperCase(),
        `**${alias.toLowerCase()}:**`,
        `  **${alias}:**  `,
      ]) {
        expect(fixed(written), written).toBe(`### ${name}`);
      }
    });

    it('rewrites a wrongly formatted heading', () => {
      expect(fixed('### **Done when:**')).toBe('### Done when');
      expect(fixed('### AC')).toBe('### Acceptance criteria');
      expect(fixed('## Acceptance criterion ##')).toBe('## Acceptance criteria');
    });

    it('rewrites leading # markers with no space as a label', () => {
      expect(fixed('#Done when')).toBe('### Done when');
    });

    it('accepts custom sections', () => {
      const sections = [{ name: 'Exit criteria', aliases: ['Exit criteria', 'Exit'] }];

      expect(normalizeCriteriaHeadings('**Exit:**', sections).body).toBe('### Exit criteria');
    });
  });

  describe('heading level', () => {
    it('keeps the level of a line that is already a heading', () => {
      expect(fixed('# Notes\n\n## **Done when:**')).toBe('# Notes\n\n## Done when');
      expect(fixed('#### AC:')).toBe('#### Acceptance criteria');
    });

    it('gives a label the most common level among the other headings', () => {
      const body = ['# Title', '', '## One', '', '## Two', '', '**Done when:**'].join('\n');

      expect(fixed(body)).toBe(
        ['# Title', '', '## One', '', '## Two', '', '## Done when'].join('\n'),
      );
    });

    it('picks the level used first on a tie', () => {
      expect(fixed('#### A\n\n## B\n\n**AC**')).toBe('#### A\n\n## B\n\n#### Acceptance criteria');
    });

    it('uses ### when the body has no other headings', () => {
      expect(fixed('Some text.\n\n**Done when:**\n\n- [ ] It works')).toBe(
        'Some text.\n\n### Done when\n\n- [ ] It works',
      );
    });

    it('ignores headings inside code blocks when counting levels', () => {
      const body = ['```md', '# Not a heading', '# Nor this', '```', '', '**AC:**'].join('\n');

      expect(fixed(body)).toContain('\n### Acceptance criteria');
    });
  });

  describe('lines that must not change', () => {
    it.each([
      ['a fenced code block', '```\n**Done when:**\n```'],
      ['a tilde fenced code block', '~~~md\nAC\n~~~'],
      ['a longer fence closed only by a matching one', '````\n```\nDone when\n```\n````'],
      ['an indented code block', 'Text\n\n    **Done when:**'],
      ['a list item', '- **Acceptance criteria:**'],
      ['a numbered list item', '1. Done when'],
      ['a checkbox', '- [ ] Done when'],
      ['a blockquote', '> **Done when:**'],
      ['an HTML comment', '<!--\n**Done when:**\n-->'],
      ['a prose sentence', 'Done when the tests pass.'],
      ['a label followed by text', '**Done when:** the tests pass'],
      ['an unrelated bold label', '**Notes:**'],
      ['a correct heading', '### Done when'],
      ['a correct heading at another level', '## Acceptance criteria'],
      ['a correct heading in another case', '### done WHEN'],
      ['a correct heading with closing markers', '### Expected output ###'],
    ])('leaves %s alone', (_, body) => {
      expect(normalizeCriteriaHeadings(body)).toEqual({ body, changes: [] });
    });

    it('fixes lines again after a code block closes', () => {
      expect(fixed('```\nAC\n```\n\nAC')).toBe('```\nAC\n```\n\n### Acceptance criteria');
    });

    it('fixes lines again after an HTML comment closes', () => {
      expect(fixed('<!-- note -->\nAC\n<!--\nAC\n-->\nAC')).toBe(
        '<!-- note -->\n### Acceptance criteria\n<!--\nAC\n-->\n### Acceptance criteria',
      );
    });
  });

  it('keeps Windows line endings', () => {
    expect(fixed('Intro\r\n\r\n**AC:**\r\n\r\n- [ ] One\r\n')).toBe(
      'Intro\r\n\r\n### Acceptance criteria\r\n\r\n- [ ] One\r\n',
    );
  });

  it('returns each change as before and after', () => {
    const { changes } = normalizeCriteriaHeadings('**AC:**\n\n- [ ] One\n\n  _Done when_  ');

    expect(changes).toEqual([
      { before: '**AC:**', after: '### Acceptance criteria' },
      { before: '_Done when_', after: '### Done when' },
    ]);
  });

  it('is idempotent', () => {
    const bodies = [
      ISSUE_60_BODY,
      '# Title\n\n## **AC**\n\n**Done when:**\n\n```\nEO\n```\n\n- [ ] One',
      'Intro\r\n\r\n__expected output:__\r\n',
    ];

    for (const body of bodies) {
      const once = fixed(body);
      expect(normalizeCriteriaHeadings(once)).toEqual({ body: once, changes: [] });
    }
  });

  it('returns an empty body unchanged', () => {
    expect(normalizeCriteriaHeadings('')).toEqual({ body: '', changes: [] });
  });

  it('lets the checklist find #60 unticked criteria (regression)', () => {
    expect(findUncheckedCriteria(ISSUE_60_BODY)).toEqual([]);

    const result = normalizeCriteriaHeadings(ISSUE_60_BODY);

    expect(result.changes).toEqual([
      { before: '**Acceptance criteria:**', after: '### Acceptance criteria' },
    ]);
    expect(findUncheckedCriteria(result.body)).toEqual([
      'Re-running CI on the Release PR passes the "Check formatting" step',
    ]);
  });
});

describe('formatHeadingFixComment', () => {
  const README = 'https://github.com/owner/repo/blob/main/README.md#issue-checklist';

  it('shows the change as a diff, links the README and warns about simultaneous edits', () => {
    const comment = formatHeadingFixComment(
      [{ before: '**Acceptance criteria:**', after: '### Acceptance criteria' }],
      README,
    );

    expect(comment).toBe(
      [
        'Reformatted 1 section title so the issue checklist can find its checkboxes:',
        '',
        '```diff',
        '- **Acceptance criteria:**',
        '+ ### Acceptance criteria',
        '```',
        '',
        'Criteria sections need a Markdown heading. See [Issue checklist](https://github.com/owner/repo/blob/main/README.md#issue-checklist). If you were editing this issue at the same moment, check that your change is still there.',
      ].join('\n'),
    );
  });

  it('lists every change and pluralises the count', () => {
    const comment = formatHeadingFixComment(
      [
        { before: '**AC:**', after: '### Acceptance criteria' },
        { before: 'Done when:', after: '### Done when' },
      ],
      README,
    );

    expect(comment).toMatch(/^Reformatted 2 section titles /);
    expect(comment).toContain(
      '```diff\n- **AC:**\n+ ### Acceptance criteria\n- Done when:\n+ ### Done when\n```',
    );
  });
});
