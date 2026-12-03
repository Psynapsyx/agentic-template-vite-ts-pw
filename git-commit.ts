// Build-time helper shared by vite.config.ts and playwright.config.ts.
// Like those configs, this file sits outside the folders `tsc` checks, so it
// can use Node built-ins without adding @types/node to the project.
import { execSync } from 'node:child_process';

/**
 * Returns the short SHA of the checked-out commit (HEAD), e.g. "a1b2c3d",
 * or null when it can't be read, e.g. when building outside a git checkout.
 *
 * It reads the checkout rather than GITHUB_SHA on purpose: the deploy workflow
 * runs on workflow_run, where GITHUB_SHA is the latest commit on main, but it
 * checks out the commit CI tested, so HEAD is the commit actually built.
 */
export function shortCommitSha() {
  try {
    const sha = execSync('git rev-parse --short HEAD', {
      encoding: 'utf8',
      // Keep git's "not a git repository" message out of the build output.
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return /^[0-9a-f]{7,40}$/.test(sha) ? sha : null;
  } catch {
    return null;
  }
}
