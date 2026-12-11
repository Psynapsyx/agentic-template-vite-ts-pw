// Resets autodev.json to the defaults in options.ts, or checks that it is.
//
// Usage:
//   node scripts/autodev/reset-defaults.ts           rewrite autodev.json
//   node scripts/autodev/reset-defaults.ts --check   exit 1 if it isn't at the defaults
//
// `npm run autodev:defaults` and `npm run autodev:check` run these. Used when
// setting up a project from the template, and by the release workflows (see
// "Resetting to the defaults" in docs/AUTODEV.md).
//
// Like hook.ts, this entry point uses Node built-ins, so tsconfig.json leaves
// it out of `tsc`. Its logic is in defaults.ts, which is unit-tested.

import { readFileSync, writeFileSync } from 'node:fs';
import { CONFIG_FILE } from './config.ts';
import { findNonDefaults, formatNonDefaults, resetToDefaults } from './defaults.ts';

try {
  const args = process.argv.slice(2);
  const check = args.includes('--check');
  const unknown = args.filter((arg) => arg !== '--check');
  if (unknown.length > 0) throw new Error('Usage: reset-defaults.ts [--check]');

  let text = null;
  try {
    text = readFileSync(CONFIG_FILE, 'utf8');
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }

  if (check) {
    const items = findNonDefaults(text);
    if (items.length > 0) {
      console.error(formatNonDefaults(items));
      process.exit(1);
    }
    console.log(`${CONFIG_FILE} is at its defaults.`);
  } else {
    const result = resetToDefaults(text);
    if (result.changed) writeFileSync(CONFIG_FILE, result.text);
    if (result.changes.length === 0) {
      console.log(`${CONFIG_FILE}: every option was already at its default.`);
    } else {
      console.log(`${CONFIG_FILE}: reset to defaults:`);
      for (const change of result.changes) console.log(`  ${change}`);
    }
  }
} catch (error) {
  console.error(error.message ?? String(error));
  process.exit(1);
}
