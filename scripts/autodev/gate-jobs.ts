// Reads autodev options for a workflow's "options" job: for each option, it
// appends `option=true` or `option=false` to $GITHUB_OUTPUT, for the gated
// job's `if`, and logs whether that job runs or is skipped, naming the option.
// See "Workflow options" in docs/AUTODEV.md for how to use it safely: check
// out the default branch, or the commit being deployed, never a PR's head.
//
// Usage:
//   node scripts/autodev/gate-jobs.ts <option> <what it gates> [...more pairs]
//   node scripts/autodev/gate-jobs.ts deployOnMerge 'the deploy'
//
// It reads autodev.json in the current folder. A missing file means all
// defaults. Like read-option.ts, it never reads autodev.local.json. An invalid
// file or an unknown option exits with code 1 and an error, so a typo fails
// the job instead of skipping it. Outside GitHub Actions ($GITHUB_OUTPUT
// unset), it prints the output lines instead.
//
// Like hook.ts, this entry point uses Node built-ins, so tsconfig.json leaves
// it out of `tsc`. Its logic is in gate.ts and config.ts, which are
// unit-tested.

import { appendFileSync, readFileSync } from 'node:fs';
import { CONFIG_FILE, parseConfig } from './config.ts';
import { gateJobs, parseGateArgs } from './gate.ts';

try {
  const gates = parseGateArgs(process.argv.slice(2));
  let text = null;
  try {
    text = readFileSync(CONFIG_FILE, 'utf8');
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }
  const { outputs, log } = gateJobs(parseConfig(text), gates);
  for (const line of log) console.log(line);

  const lines = outputs.map((line) => `${line}\n`).join('');
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, lines);
  else process.stdout.write(lines);
} catch (error) {
  console.error(error.message ?? String(error));
  process.exit(1);
}
