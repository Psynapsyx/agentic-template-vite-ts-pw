// Claude Code PostToolUse hook for Edit, Write and MultiEdit, registered in
// .claude/settings.json. It runs Prettier on the file the tool just changed,
// so "Format check failed" doesn't reach CI. Only Claude Code runs it: other
// agents and editors rely on `npm run format` and the CI check.
//
// Run with Node 22.18 or later, which runs .ts files directly. It uses Node
// built-ins only (no jq), so it works on Windows and Linux.
//
// It never blocks the edit: --ignore-unknown skips files Prettier can't
// format, a file in .prettierignore is skipped too, and any failure exits 0.

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { editedFilePath } from '../../scripts/claude-hooks/editedFilePath.ts';

try {
  const filePath = editedFilePath(readFileSync(0, 'utf8'));
  if (filePath !== null) {
    // Run from the project root so Prettier finds .prettierrc and .prettierignore.
    spawnSync(
      process.execPath,
      [
        'node_modules/prettier/bin/prettier.cjs',
        '--write',
        '--ignore-unknown',
        '--log-level=silent',
        filePath,
      ],
      { cwd: process.env.CLAUDE_PROJECT_DIR || process.cwd(), stdio: 'ignore', windowsHide: true },
    );
  }
} catch {
  // Formatting is a convenience: never fail the edit.
}
