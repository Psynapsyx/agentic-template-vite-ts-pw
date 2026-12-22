// Claude Code SessionStart hook, registered in .claude/settings.json. A fresh
// cloud session has no node_modules, so this runs `npm ci` when it is missing
// and does nothing otherwise. Without it the Prettier hook
// (format-edited-file.mjs) silently does nothing. Only Claude Code runs it:
// other agents and editors run `npm install` themselves.
//
// Run with Node 22.18 or later, which runs .ts files directly. It uses Node
// built-ins only, so it works on Windows and Linux.
//
// It never blocks the session: a failed install is reported on stderr and the
// hook still exits 0.

import { spawnSync } from 'node:child_process';
import { console } from 'node:console';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { installDecision } from '../../scripts/claude-hooks/installDecision.ts';

try {
  const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const decision = installDecision({
    nodeModulesExists: existsSync(join(root, 'node_modules')),
    lockfileExists: existsSync(join(root, 'package-lock.json')),
  });
  if (decision === 'install') {
    // npm is npm.cmd on Windows, which only runs through a shell. stdout goes
    // to stderr so npm's output isn't added to the session's context.
    const result = spawnSync('npm', ['ci', '--no-audit', '--no-fund'], {
      cwd: root,
      shell: process.platform === 'win32',
      stdio: ['ignore', process.stderr, process.stderr],
      windowsHide: true,
    });
    if (result.status !== 0) {
      console.error(
        `install-dependencies hook: "npm ci" failed (${result.error?.message ?? `exit code ${result.status}`}). ` +
          'Run it yourself; the session starts anyway.',
      );
    }
  }
} catch (error) {
  console.error(`install-dependencies hook: ${error instanceof Error ? error.message : error}`);
}
