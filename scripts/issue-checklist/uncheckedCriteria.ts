// Finds checkboxes in an issue body. Every checkbox counts as required,
// wherever it is: optional items should be plain bullets, or checkboxes in a
// comment on the issue, which this doesn't read.
// Used by .github/workflows/issue-checklist.yml to reopen issues that were
// closed (usually by a merged PR) before every checkbox was ticked, and to
// nudge issues that have no checkboxes at all (see checkboxNudge.ts).
//
// This module must stay free of Node APIs and dependencies: the workflow
// imports it directly with Node's built-in TypeScript type stripping.

// A fence opens with 3+ backticks or tildes. Leading spaces are allowed so
// that fences inside list items count too.
const FENCE = /^\s*(`{3,}|~{3,})/;
const CLOSING_FENCE = /^\s*(`{3,}|~{3,})\s*$/;
const CHECKBOX = /^\s*[-*+]\s+\[([ xX])\]\s+(.+?)\s*$/;
const COMMENT_OPEN = '<!--';
const COMMENT_CLOSE = '-->';

/** One checkbox found in an issue body. */
export interface Checkbox {
  text: string;
  ticked: boolean;
}

/**
 * Returns the text of every unticked checkbox (`- [ ] ...`) in the body,
 * under any heading or none. Checkboxes inside fenced code blocks (examples)
 * and HTML comments (not visible, so they can't be ticked) are ignored.
 */
export function findUncheckedCriteria(body: string): string[] {
  return findCheckboxes(body)
    .filter((box) => !box.ticked)
    .map((box) => box.text);
}

/**
 * Reports whether the body has at least one checkbox, ticked or not, using
 * the same rules as findUncheckedCriteria.
 */
export function hasCheckboxes(body: string): boolean {
  return findCheckboxes(body).length > 0;
}

/**
 * Returns every checkbox (`- [ ]`, `- [x]` or `- [X]`) in the body, in order.
 * Checkboxes inside fenced code blocks and HTML comments are ignored.
 */
export function findCheckboxes(body: string): Checkbox[] {
  const boxes: Checkbox[] = [];
  let fence: string | null = null;
  let inComment = false;

  for (const rawLine of body.split(/\r?\n/)) {
    let line = rawLine;

    if (inComment) {
      const end = line.indexOf(COMMENT_CLOSE);
      if (end === -1) continue;
      line = line.slice(end + COMMENT_CLOSE.length);
      inComment = false;
    }

    if (fence !== null) {
      // A closing fence uses the same character, at least as many times,
      // with nothing after it.
      const closing = CLOSING_FENCE.exec(line);
      if (closing && closing[1][0] === fence[0] && closing[1].length >= fence.length) {
        fence = null;
      }
      continue;
    }

    const opening = FENCE.exec(line);
    if (opening) {
      fence = opening[1];
      continue;
    }

    ({ line, inComment } = stripComments(line));

    const box = CHECKBOX.exec(line);
    if (box) boxes.push({ text: box[2], ticked: box[1] !== ' ' });
  }

  return boxes;
}

/**
 * Removes HTML comments from one line, leaving `<!--` inside inline code alone. If a comment opens but doesn't close
 * on this line, returns the text before it and reports that a comment is
 * still open.
 */
function stripComments(line: string): { line: string; inComment: boolean } {
  let rest = line;
  let kept = '';
  for (;;) {
    const start = indexOfCommentOpen(rest);
    if (start === -1) return { line: kept + rest, inComment: false };
    kept += rest.slice(0, start);
    const end = rest.indexOf(COMMENT_CLOSE, start + COMMENT_OPEN.length);
    if (end === -1) return { line: kept, inComment: true };
    rest = rest.slice(end + COMMENT_CLOSE.length);
  }
}

/**
 * Finds the first `<!--` that is not inside an inline code span, or -1. A span
 * opens with a run of backticks and closes at the next run of the same
 * length; an opening run with no match on the line is plain text.
 */
function indexOfCommentOpen(text: string): number {
  let i = 0;
  while (i < text.length) {
    if (text[i] === '`') {
      let run = 1;
      while (text[i + run] === '`') run++;
      const close = text.indexOf('`'.repeat(run), i + run);
      i = close === -1 ? i + run : close + run;
    } else if (text.startsWith(COMMENT_OPEN, i)) {
      return i;
    } else {
      i++;
    }
  }
  return -1;
}

/** Builds the comment posted when an issue is reopened. */
export function formatReopenComment(unchecked: readonly string[]): string {
  const items = unchecked.map((item) => `- [ ] ${item}`).join('\n');
  return [
    'Reopened because some checkboxes in the issue are still unticked:',
    '',
    items,
    '',
    'Every checkbox in an issue counts as required. Tick them when they are done and close the issue again. If an item is optional, make it a plain bullet, or move it to a comment on the issue. If it is no longer needed, remove it, or close the issue as "not planned".',
  ].join('\n');
}
