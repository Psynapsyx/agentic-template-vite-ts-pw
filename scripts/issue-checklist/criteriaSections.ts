// The issue sections whose checkboxes count as required criteria, and the
// near-miss spellings that are rewritten to them. To accept another
// spelling, add it to `aliases` (matching ignores case).
//
// This module must stay free of Node APIs and dependencies: the workflow
// imports it directly with Node's built-in TypeScript type stripping.

export interface CriteriaSection {
  /** The heading text the checklist looks for. */
  readonly name: string;
  /** Spellings rewritten to `name`, compared case-insensitively. */
  readonly aliases: readonly string[];
}

export const CRITERIA_SECTIONS: readonly CriteriaSection[] = [
  {
    name: 'Acceptance criteria',
    aliases: ['Acceptance criteria', 'Acceptance criterion', 'AC'],
  },
  {
    name: 'Done when',
    aliases: ['Done when'],
  },
  {
    name: 'Expected output',
    aliases: ['Expected output', 'EO'],
  },
];
