// Checks that the "Using this template" docs in README.md stay true to the repo.
//
// Files are read with Vite's import.meta.glob (Vitest supports it), not
// node:fs: scripts/ is type-checked without Node's types (see git-commit.ts).
import { describe, expect, it } from 'vitest';
import { findUncheckedCriteria } from '../issue-checklist/uncheckedCriteria.ts';

const MARKER = 'TODO(template)';

// Every file in the repo, keyed by its path from the repo root, e.g. "/README.md".
// Vite skips hidden folders unless a pattern names them, so the committed ones
// and the root dotfiles are listed explicitly. Build and test output, and
// local-only files, are left out.
const repoFiles = import.meta.glob<string>(
  [
    '/**/*',
    '/.github/**/*',
    '/.claude/**/*',
    '/.*',
    '!/dist/**',
    '!/coverage/**',
    '!/playwright-report/**',
    '!/test-results/**',
    '!/.claude/settings.local.json',
    '!/autodev.local.json',
    '!/.env*',
  ],
  { query: '?raw', import: 'default', eager: true },
);

// Files that mention the marker in their text without being placeholders.
const MENTIONS_ONLY = new Set([
  '/docs/examples/setup-project.md',
  '/scripts/template/templateDocs.test.ts',
]);

function readRepoFile(path: string): string {
  const content = repoFiles[path];
  if (content === undefined) throw new Error(`${path} not found`);
  return content;
}

/**
 * Returns the file paths in the first column of the README's "Placeholders"
 * table: every `code span` in that column, in order.
 */
function placeholderTableFiles(readme: string): string[] {
  const afterHeading = readme.split(/^### Placeholders\s*$/m)[1] ?? '';
  const section = afterHeading.split(/^#{1,3} /m)[0] ?? '';
  return section
    .split('\n')
    .filter((line) => line.startsWith('|'))
    .flatMap((line) => {
      const firstCell = line.split('|')[1] ?? '';
      return [...firstCell.matchAll(/`([^`]+)`/g)].map((match) => match[1] ?? '');
    });
}

describe('placeholderTableFiles', () => {
  it('returns the code spans in the first column of the Placeholders table', () => {
    const readme = [
      '### Placeholders',
      '',
      '| File | What to replace |',
      '| ---- | --------------- |',
      '| `a.ts`, `b.ts` | The `name` |',
      '| `c.md` | Text |',
      '',
      '## Next section',
      '',
      '| `not-this.ts` | x |',
    ].join('\n');

    expect(placeholderTableFiles(readme)).toEqual(['a.ts', 'b.ts', 'c.md']);
  });

  it('returns nothing when there is no Placeholders section', () => {
    expect(placeholderTableFiles('# Title\n\n| `a.ts` | x |')).toEqual([]);
  });
});

describe('README "Placeholders" table', () => {
  const listed = placeholderTableFiles(readRepoFile('/README.md'));

  it(`lists every file that has a ${MARKER} marker`, () => {
    const marked = Object.entries(repoFiles)
      .filter(([path, content]) => content.includes(MARKER) && !MENTIONS_ONLY.has(path))
      .map(([path]) => path.slice(1));

    expect(marked.filter((path) => !listed.includes(path))).toEqual([]);
  });

  it('lists only files that exist', () => {
    expect(listed.filter((path) => !(`/${path}` in repoFiles))).toEqual([]);
  });
});

describe('docs/examples/setup-project.md', () => {
  it('has a checklist the reopen workflow reads, with every box in it', () => {
    const body = readRepoFile('/docs/examples/setup-project.md');
    const boxes = body.match(/^- \[ \] /gm) ?? [];

    expect(boxes.length).toBeGreaterThan(0);
    expect(findUncheckedCriteria(body)).toHaveLength(boxes.length);
  });
});

describe('.template-version', () => {
  it('holds a version on a line release-please updates', () => {
    expect(readRepoFile('/.template-version')).toMatch(
      /^\d+\.\d+\.\d+ # x-release-please-version\n$/,
    );
  });
});
