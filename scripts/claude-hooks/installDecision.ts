// Decides whether the SessionStart hook should install dependencies.
// Used by .claude/hooks/install-dependencies.mjs. Kept apart from it so it can
// be unit tested; the entry point only does the I/O.

export type InstallDecision = 'install' | 'already-installed' | 'no-lockfile';

/**
 * Install only when `node_modules` is missing, and only when there is a
 * `package-lock.json` for `npm ci` to install from.
 */
export function installDecision(state: {
  nodeModulesExists: boolean;
  lockfileExists: boolean;
}): InstallDecision {
  if (state.nodeModulesExists) return 'already-installed';
  if (!state.lockfileExists) return 'no-lockfile';
  return 'install';
}
