// The autodev options: on/off switches in autodev.json for how much agents and
// automation do without the owner. See docs/AUTODEV.md.
//
// This table is the one place each option is defined. autodev.schema.json must
// match it (schema.test.ts checks that), and the loader rejects any key that
// isn't in it.
//
// Naming rule: `true` always means "more automatic". Things that already
// happen on their own default to `true`; new loosenings of the guardrails
// default to `false`.
//
// This module must stay free of Node APIs and dependencies: the hook and the
// workflows import it directly with Node's built-in TypeScript type stripping.

/** What makes an option take effect. */
export type EnforcedBy = 'hook' | 'workflow' | 'instructions';

/** One option: a key in autodev.json. */
export interface OptionDefinition {
  /** The key in autodev.json. */
  readonly key: string;
  /** The value used when autodev.json doesn't set the key. */
  readonly default: boolean;
  /** What `true` lets happen without the owner. Also used by the schema. */
  readonly description: string;
  /** What makes the option take effect. */
  readonly enforcedBy: EnforcedBy;
}

/**
 * Every option. Empty for now: each option is added by its own follow-up
 * issue, which adds a row here and the matching property to
 * autodev.schema.json.
 */
export const OPTIONS: readonly OptionDefinition[] = [];
