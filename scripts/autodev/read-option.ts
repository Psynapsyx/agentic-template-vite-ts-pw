// Prints one autodev option's value, "true" or "false", for a workflow step.
// See "Reading an option in a workflow" in docs/AUTODEV.md for how to use it
// safely: check out the default branch first, never a PR's head.
//
// Usage:
//   node scripts/autodev/read-option.ts <option> [path to autodev.json]
//
// The path defaults to autodev.json in the current folder. A missing file
// means all defaults. It never reads autodev.local.json: that file holds the
// owner's local overrides for the hook, and workflows must use the committed
// settings alone. An invalid file or an unknown option exits with code 1
// and an error, so a typo fails the job instead of reading as false.
//
// Like hook.ts, this entry point uses Node built-ins, so tsconfig.json leaves
// it out of `tsc`. Its logic is in config.ts, which is unit-tested.

import { readFileSync } from 'node:fs';
import { CONFIG_FILE, parseConfig, readOption } from './config.ts';

const [key, path = CONFIG_FILE] = process.argv.slice(2);

try {
  if (key === undefined) throw new Error('Usage: read-option.ts <option> [path]');
  let text = null;
  try {
    text = readFileSync(path, 'utf8');
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }
  console.log(readOption(parseConfig(text), key));
} catch (error) {
  console.error(error.message ?? String(error));
  process.exit(1);
}
