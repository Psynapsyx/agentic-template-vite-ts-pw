// Resets autodev.json to the defaults in options.ts, and checks whether it is
// there. This repo's autodev.json may differ from the defaults on purpose; the
// reset keeps those values out of releases of the template and out of projects
// made from it (#140). See "Resetting to the defaults" in docs/AUTODEV.md.
//
// This module must stay free of Node APIs and dependencies: it's pure, so it's
// easy to test, and the entry point (reset-defaults.ts) does the file work.

import { CONFIG_FILE, parseConfig } from './config.ts';
import { OPTIONS, type OptionDefinition, type OptionValue } from './options.ts';

/** The schema line a reset file always starts with. */
const SCHEMA_PATH = './autodev.schema.json';

/** One option whose value in autodev.json is not its default. */
export interface NonDefault {
  readonly key: string;
  /** The value in the file. */
  readonly value: OptionValue;
  readonly default: OptionValue;
}

/**
 * Returns the options autodev.json sets to something other than the default.
 * A missing file, or a key left out, counts as the default. Throws
 * AutodevConfigError if the file is invalid.
 */
export function findNonDefaults(
  text: string | null,
  options: readonly OptionDefinition[] = OPTIONS,
): NonDefault[] {
  const config = parseConfig(text, options);
  return options
    .filter((option) => config[option.key] !== option.default)
    .map((option) => ({
      key: option.key,
      value: config[option.key] ?? option.default,
      default: option.default,
    }));
}

/** What a reset produces. */
export interface ResetResult {
  /** The new text of autodev.json: every option at its default. */
  readonly text: string;
  /** The options whose value changed, as "key: true -> false". Empty if none. */
  readonly changes: string[];
  /** True if `text` differs from the text that was passed in. */
  readonly changed: boolean;
}

/**
 * Rewrites autodev.json so every option in the table has its default, in table
 * order, after `$schema`. Covers every option, including ones added later.
 * Throws AutodevConfigError if the file is invalid, so a broken file is
 * reported instead of silently overwritten.
 */
export function resetToDefaults(
  text: string | null,
  options: readonly OptionDefinition[] = OPTIONS,
): ResetResult {
  const changes = findNonDefaults(text, options).map(
    (item) => `${item.key}: ${item.value} -> ${item.default}`,
  );
  const body = Object.fromEntries(options.map((option) => [option.key, option.default]));
  const next = `${JSON.stringify({ $schema: SCHEMA_PATH, ...body }, null, 2)}\n`;
  return { text: next, changes, changed: next !== text };
}

/** The message `--check` prints when autodev.json isn't at the defaults. */
export function formatNonDefaults(items: readonly NonDefault[]): string {
  const lines = items.map(
    (item) => `  ${item.key} is ${item.value}, the default is ${item.default}`,
  );
  return [
    `${CONFIG_FILE} is not at its defaults:`,
    ...lines,
    'Run `npm run autodev:defaults` and commit the result to this branch.',
  ].join('\n');
}
