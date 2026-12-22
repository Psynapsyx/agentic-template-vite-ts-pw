import { describe, expect, it } from 'vitest';
import { installDecision } from './installDecision.ts';

describe('installDecision', () => {
  it('installs when node_modules is missing and a lockfile exists', () => {
    expect(installDecision({ nodeModulesExists: false, lockfileExists: true })).toBe('install');
  });

  it('does nothing when node_modules exists', () => {
    expect(installDecision({ nodeModulesExists: true, lockfileExists: true })).toBe(
      'already-installed',
    );
  });

  it('does nothing when node_modules exists and there is no lockfile', () => {
    expect(installDecision({ nodeModulesExists: true, lockfileExists: false })).toBe(
      'already-installed',
    );
  });

  it('does nothing when there is no lockfile for npm ci to use', () => {
    expect(installDecision({ nodeModulesExists: false, lockfileExists: false })).toBe(
      'no-lockfile',
    );
  });
});
