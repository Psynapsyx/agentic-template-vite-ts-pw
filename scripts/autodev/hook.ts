// Claude Code PreToolUse hook for the Bash and PowerShell tools, registered in
// .claude/settings.json. It loads autodev.json and blocks commands that a rule
// in rules.ts forbids under that config. See docs/AUTODEV.md.
//
// Run with Node 24, which runs .ts files directly:
//   node scripts/autodev/hook.ts < event.json
//
// It reads the hook event as JSON on stdin. To block a command it prints a
// "deny" decision, whose reason the agent sees. Otherwise it prints nothing,
// and the command goes through Claude Code's usual permission checks.
//
// It never crashes the session: if it can't read the config it uses the
// defaults and says so, and any other error lets the command through with a
// warning. The always-on rules (the agent-ready trust gate) don't depend on
// the config, so a broken config can't turn them off.
//
// Like git-commit.ts, this entry point uses Node built-ins, so tsconfig.json
// leaves it out of `tsc` (the project has no @types/node). Its logic lives in
// the type-checked, unit-tested modules it imports.

import { readFile } from 'node:fs/promises';
import { CONFIG_FILE, defaultConfig, parseConfig } from './config.ts';
import { evaluate } from './rules.ts';

const configUrl = new URL(`../../${CONFIG_FILE}`, import.meta.url);

/** Loads autodev.json. A missing file means all defaults. */
async function loadConfig() {
  let text = null;
  try {
    text = await readFile(configUrl, 'utf8');
  } catch (error) {
    if (error?.code !== 'ENOENT') {
      return { config: defaultConfig(), warning: `couldn't read ${CONFIG_FILE}: ${error}` };
    }
  }
  try {
    return { config: parseConfig(text), warning: null };
  } catch (error) {
    return { config: defaultConfig(), warning: error.message };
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

  const { config, warning } = await loadConfig();
  const decision = evaluate(command, config);
  const output = {};

  if (warning !== null) {
    output.systemMessage = `autodev hook: ${warning} Using the default options until it's fixed.`;
  }
  if (decision.action === 'block') {
    output.hookSpecificOutput = {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: decision.reason,
    };
  }
  return output;
}

let output;
try {
  output = await main();
} catch (error) {
  output = { systemMessage: `autodev hook failed, so the command was not checked: ${error}` };
}
if (Object.keys(output).length > 0) process.stdout.write(JSON.stringify(output));
