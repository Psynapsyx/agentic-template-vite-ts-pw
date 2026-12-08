// Claude Code PreToolUse hook for the Bash and PowerShell tools, registered in
// .claude/settings.json. It loads autodev.json, with the owner's local
// overrides from autodev.local.json on top, and blocks commands that a rule in
// rules.ts forbids under that config. See docs/AUTODEV.md.
//
// Run with Node 24, which runs .ts files directly:
//   node scripts/autodev/hook.ts < event.json
//
// It reads the hook event as JSON on stdin. To block a command it prints a
// "deny" decision, whose reason the agent sees. Otherwise it prints nothing,
// or only a message for the user (a warning, or that a local override allowed
// the command), and the command goes through Claude Code's usual permission
// checks.
//
// It never crashes the session: if it can't read the config it uses the
// defaults and says so, and any other error lets the command through with a
// warning. The always-on rules (the agent-ready trust gate) don't depend on
// the config, so a broken config can't turn them off. A merge it can't check,
// because gh fails, is blocked, not let through.
//
// Like git-commit.ts, this entry point uses Node built-ins, so tsconfig.json
// leaves it out of `tsc` (the project has no @types/node). Its logic lives in
// the type-checked, unit-tested modules it imports.

import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { CONFIG_FILE, LOCAL_CONFIG_FILE, loadConfig } from './config.ts';
import { hookOutput } from './hookOutput.ts';
import { withTimeBudget } from './merge.ts';
import { evaluate, RULES } from './rules.ts';

// A merge check makes several gh calls (the PR, the branch rules, the checks,
// and one per issue the PR closes). All of them together must finish well
// inside the hook's timeout in .claude/settings.json (30 seconds): a hook that
// times out lets the command through, while a lookup that runs out of time
// blocks the merge.
const GH_BUDGET_MS = 20000;
const GH_CALL_TIMEOUT_MS = 8000;

/**
 * Runs gh in the folder the agent's command runs in, so a merge that names
 * no PR looks up that folder's branch. Throws if gh fails or the budget runs
 * out.
 */
function ghRunner(cwd) {
  const run = (args, timeout) =>
    execFileSync('gh', args, {
      cwd,
      encoding: 'utf8',
      timeout,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
  return withTimeBudget(run, GH_BUDGET_MS, GH_CALL_TIMEOUT_MS, Date.now);
}

/** Reads a file at the repo root: its text, null if missing, or { error }. */
async function readRootFile(name) {
  try {
    return await readFile(new URL(`../../${name}`, import.meta.url), 'utf8');
  } catch (error) {
    return error?.code === 'ENOENT' ? null : { error: String(error) };
  }
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

async function main() {
  const event = JSON.parse(await readStdin());
  const command = event?.tool_input?.command;
  if (typeof command !== 'string') return {};

  const loaded = loadConfig(await readRootFile(CONFIG_FILE), await readRootFile(LOCAL_CONFIG_FILE));
  const cwd = typeof event.cwd === 'string' ? event.cwd : process.cwd();
  const decision = evaluate(command, loaded.config, RULES, ghRunner(cwd));
  return hookOutput(decision, loaded);
}

let output;
try {
  output = await main();
} catch (error) {
  output = { systemMessage: `autodev hook failed, so the command was not checked: ${error}` };
}
if (Object.keys(output).length > 0) process.stdout.write(JSON.stringify(output));
