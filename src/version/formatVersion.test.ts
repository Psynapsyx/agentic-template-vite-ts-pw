import { describe, expect, it } from 'vitest';
import packageJson from '../../package.json' with { type: 'json' };
import { formatVersion } from './formatVersion';

describe('formatVersion', () => {
  it('prefixes the version with "v"', () => {
    expect(formatVersion('0.1.0')).toBe('v0.1.0');
  });

  it('keeps pre-release and build suffixes', () => {
    expect(formatVersion('1.0.0-beta.2')).toBe('v1.0.0-beta.2');
  });

  it('appends the short commit SHA in brackets', () => {
    expect(formatVersion('0.1.0', 'a1b2c3d')).toBe('v0.1.0 (a1b2c3d)');
  });

  it('shows just the version when the commit SHA is null', () => {
    expect(formatVersion('0.1.0', null)).toBe('v0.1.0');
  });

  it('shows just the version when the commit SHA is empty', () => {
    expect(formatVersion('0.1.0', '')).toBe('v0.1.0');
  });
});

describe('__APP_VERSION__', () => {
  it('is injected from package.json', () => {
    expect(__APP_VERSION__).toBe(packageJson.version);
  });
});

describe('__APP_COMMIT__', () => {
  // Tests run in a git checkout, so the SHA must be present. The no-git (null)
  // case can't be unit-tested here: the value is fixed when Vitest loads the config.
  it('is injected as the short commit SHA of the checkout', () => {
    expect(__APP_COMMIT__).toMatch(/^[0-9a-f]{7,40}$/);
  });
});
