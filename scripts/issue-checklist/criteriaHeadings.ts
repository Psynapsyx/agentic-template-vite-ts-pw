// Rewrites near-miss criteria section titles (for example a bold
// `**Acceptance criteria:**` label) as proper Markdown headings, so that
// findUncheckedCriteria can find the checkboxes under them. Used by
// .github/workflows/issue-checklist.yml when an issue is opened, edited or
// closed.
//
// This module must stay free of Node APIs and dependencies: the workflow
// imports it directly with Node's built-in TypeScript type stripping.

import { CRITERIA_SECTIONS, type CriteriaSection } from './criteriaSections.ts';
import { HEADING } from './uncheckedCriteria.ts';

/** One rewritten line: what it was and what it became. */
export interface HeadingChange {
  readonly before: string;
  readonly after: string;
}

export interface NormalizeResult {
  /** The body with every near-miss title rewritten. Unchanged if `changes` is empty. */
  readonly body: string;
  readonly changes: readonly HeadingChange[];
}

/** The level given to a label when the body has no other headings. */
export const DEFAULT_HEADING_LEVEL = 3;

// Any ATX heading, allowing the up-to-three spaces of indent CommonMark does.
const ANY_HEADING = /^ {0,3}(#{1,6})(?=\s|$)/;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const INDENTED_CODE = /^( {4}|\t)/;
const LIST_ITEM = /^\s*([-*+]|\d+[.)])(\s|$)/;
const BLOCKQUOTE = /^\s*>/;

type Line =
  | { kind: 'skip' }
  | { kind: 'heading'; level: number }
  | { kind: 'near-miss'; section: CriteriaSection; level: number | null };

/**
 * Finds whole-line section titles that are close to a criteria heading but
 * formatted wrong, and rewrites them as `### <name>` headings.
 *
 * A line is a near-miss when, after stripping leading `#`s, emphasis
 * markers, a trailing colon and whitespace, it matches an alias in
 * CRITERIA_SECTIONS (ignoring case). Lines inside fenced or indented code,
 * HTML comments, list items and blockquotes are never changed, nor are
 * headings the checklist already recognises.
 *
 * A heading keeps its level. A label gets the most common level among the
 * body's other headings (the first used, on a tie), or DEFAULT_HEADING_LEVEL
 * if there are none.
 */
export function normalizeCriteriaHeadings(
  body: string,
  sections: readonly CriteriaSection[] = CRITERIA_SECTIONS,
): NormalizeResult {
  // Odd indices hold the line endings, so the body is rebuilt exactly.
  const parts = body.split(/(\r?\n)/);
  const lines = classifyLines(parts, sections);
  const labelLevel = mostCommonLevel(lines);

  const changes: HeadingChange[] = [];
  lines.forEach((line, index) => {
    if (line.kind !== 'near-miss') return;
    const before = parts[index];
    const after = `${'#'.repeat(line.level ?? labelLevel)} ${line.section.name}`;
    parts[index] = after;
    changes.push({ before: before.trim(), after });
  });

  return { body: changes.length > 0 ? parts.join('') : body, changes };
}

function classifyLines(parts: readonly string[], sections: readonly CriteriaSection[]): Line[] {
  const aliases = new Map<string, CriteriaSection>();
  for (const section of sections) {
    for (const alias of section.aliases) aliases.set(alias.toLowerCase(), section);
  }

  const lines: Line[] = [];
  let fence: string | null = null;
  let inComment = false;

  parts.forEach((text, index) => {
    if (index % 2 === 1) {
      lines.push({ kind: 'skip' });
      return;
    }

    if (fence !== null) {
      const close = FENCE.exec(text);
      if (close && close[1][0] === fence[0] && close[1].length >= fence.length) fence = null;
      lines.push({ kind: 'skip' });
      return;
    }
    const open = FENCE.exec(text);
    if (open) {
      fence = open[1];
      lines.push({ kind: 'skip' });
      return;
    }

    if (inComment) {
      if (text.includes('-->')) inComment = false;
      lines.push({ kind: 'skip' });
      return;
    }
    const commentStart = text.indexOf('<!--');
    if (commentStart !== -1) {
      inComment = !text.slice(commentStart + 4).includes('-->');
      lines.push({ kind: 'skip' });
      return;
    }

    if (INDENTED_CODE.test(text) || LIST_ITEM.test(text) || BLOCKQUOTE.test(text)) {
      lines.push({ kind: 'skip' });
      return;
    }

    lines.push(classifyText(text, aliases));
  });

  return lines;
}

function classifyText(text: string, aliases: ReadonlyMap<string, CriteriaSection>): Line {
  const heading = ANY_HEADING.exec(text);
  const level = heading ? heading[1].length : null;
  const section = aliases.get(stripMarkup(text).toLowerCase());

  if (!section) return level === null ? { kind: 'skip' } : { kind: 'heading', level };

  // Leave alone a heading the checklist already reads as this section.
  const correct = HEADING.exec(text);
  if (correct && correct[2].toLowerCase() === section.name.toLowerCase()) {
    return { kind: 'heading', level: correct[1].length };
  }

  return { kind: 'near-miss', section, level };
}

/** Strips leading `#`s, emphasis markers, a trailing colon and whitespace. */
function stripMarkup(text: string): string {
  // Drop leading `#`s, and closing ones (`### AC ###`) if it's a heading.
  let stripped = text.trim();
  if (stripped.startsWith('#')) stripped = stripped.replace(/^#+/, '').replace(/\s#+$/, '');
  let previous: string;
  do {
    previous = stripped;
    stripped = stripped
      .trim()
      .replace(/^[*_]+/, '')
      .replace(/[*_]+$/, '')
      .trim()
      .replace(/:$/, '');
  } while (stripped !== previous);
  return stripped;
}

function mostCommonLevel(lines: readonly Line[]): number {
  const counts = new Map<number, number>();
  for (const line of lines) {
    if (line.kind === 'heading') counts.set(line.level, (counts.get(line.level) ?? 0) + 1);
  }

  // Map keeps insertion order, so on a tie the level used first wins.
  let best = DEFAULT_HEADING_LEVEL;
  let bestCount = 0;
  for (const [level, count] of counts) {
    if (count > bestCount) {
      best = level;
      bestCount = count;
    }
  }
  return best;
}

/**
 * Builds the comment posted after section titles were rewritten.
 * `readmeUrl` links to the README's "Issue checklist" section.
 */
export function formatHeadingFixComment(
  changes: readonly HeadingChange[],
  readmeUrl: string,
): string {
  const titles = changes.length === 1 ? 'section title' : 'section titles';
  const diff = changes.flatMap(({ before, after }) => [`- ${before}`, `+ ${after}`]);
  return [
    `Reformatted ${changes.length} ${titles} so the issue checklist can find its checkboxes:`,
    '',
    '```diff',
    ...diff,
    '```',
    '',
    `Criteria sections need a Markdown heading. See [Issue checklist](${readmeUrl}). If you were editing this issue at the same moment, check that your change is still there.`,
  ].join('\n');
}
