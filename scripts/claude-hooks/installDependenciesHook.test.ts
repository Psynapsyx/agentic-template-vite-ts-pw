import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

// Runs the real hook script, as Claude Code does, in a throwaway project
// folder. The unit tests for installDecision can't catch a script that
// crashes before it decides anything (#182).
const hook = resolve(import.meta.dirname, '../../.claude/hooks/install-dependencies.mjs');
const folders: string[] = [];

function projectFolder(): string {
  const folder = mkdtempSync(join(tmpdir(), 'install-hook-'));
  folders.push(folder);
  return folder;
}

function runHook(folder: string) {
  return spawnSync(process.execPath, [hook], {
    cwd: folder,
    env: { ...process.env, CLAUDE_PROJECT_DIR: folder },
    encoding: 'utf8',
    timeout: 60_000,
  });
}

afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});

describe('install-dependencies hook script', () => {
  it('does nothing and exits 0 when node_modules exists', () => {
    const folder = projectFolder();
    mkdirSync(join(folder, 'node_modules'));
    writeFileSync(join(folder, 'package-lock.json'), '{}');
    const result = runHook(folder);
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
  });

  it('does nothing and exits 0 when there is no lockfile', () => {
    const result = runHook(projectFolder());
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
  });

  it('runs npm ci when node_modules is missing, reports a failed install and still exits 0', () => {
    const folder = projectFolder();
    // Not a valid lockfile, so npm ci fails at once without using the network.
    writeFileSync(join(folder, 'package-lock.json'), '{}');
    const result = runHook(folder);
    expect(result.stderr).toContain('install-dependencies hook: "npm ci" failed');
    expect(result.status).toBe(0);
  });
});
