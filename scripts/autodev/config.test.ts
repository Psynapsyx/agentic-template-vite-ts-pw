import { describe, expect, it } from 'vitest';
import {
  AutodevConfigError,
  defaultConfig,
  loadConfig,
  parseConfig,
  parseSettings,
  readOption,
} from './config.ts';
import type { OptionDefinition } from './options.ts';

// The real options table starts empty, so these tests use their own.
const OPTIONS: readonly OptionDefinition[] = [
  { key: 'onByDefault', default: true, description: 'On', enforcedBy: 'workflow' },
  { key: 'offByDefault', default: false, description: 'Off', enforcedBy: 'hook' },
];

describe('defaultConfig', () => {
  it('sets every option to its default', () => {
    expect(defaultConfig(OPTIONS)).toEqual({ onByDefault: true, offByDefault: false });
  });
});

describe('parseConfig', () => {
  it('treats a missing file as all defaults', () => {
    expect(parseConfig(null, OPTIONS)).toEqual({ onByDefault: true, offByDefault: false });
  });

  it('applies defaults for missing keys', () => {
    expect(parseConfig('{ "offByDefault": true }', OPTIONS)).toEqual({
      onByDefault: true,
      offByDefault: true,
    });
  });

  it('uses the values the file sets', () => {
    expect(parseConfig('{ "onByDefault": false, "offByDefault": true }', OPTIONS)).toEqual({
      onByDefault: false,
      offByDefault: true,
    });
  });

  it('allows a $schema key, which is not an option', () => {
    expect(parseConfig('{ "$schema": "./autodev.schema.json" }', OPTIONS)).toEqual(
      defaultConfig(OPTIONS),
    );
  });

  it('rejects an unknown key and lists the known ones', () => {
    expect(() => parseConfig('{ "onByDefualt": true }', OPTIONS)).toThrow(
      new AutodevConfigError(
        'autodev.json has an unknown option "onByDefualt". Known options: onByDefault, offByDefault.',
      ),
    );
  });

  it('says there are no options yet when the table is empty', () => {
    expect(() => parseConfig('{ "anything": true }', [])).toThrow(
      'autodev.json has an unknown option "anything". There are no options yet.',
    );
  });

  it.each([['"true"'], ['1'], ['null'], ['[]']])('rejects the non-boolean value %s', (value) => {
    expect(() => parseConfig(`{ "onByDefault": ${value} }`, OPTIONS)).toThrow(
      `autodev.json: "onByDefault" must be true or false, not ${value}.`,
    );
  });

  it('rejects text that is not JSON', () => {
    expect(() => parseConfig('{ onByDefault: true }', OPTIONS)).toThrow(
      /^autodev\.json is not valid JSON: /,
    );
  });

  it.each([['[]'], ['true'], ['null'], ['"text"']])(
    'rejects %s, which is not an object',
    (text) => {
      expect(() => parseConfig(text, OPTIONS)).toThrow('autodev.json must hold a JSON object.');
    },
  );

  it('throws AutodevConfigError, so callers can tell config errors apart', () => {
    expect(() => parseConfig('nope', OPTIONS)).toThrow(AutodevConfigError);
  });
});

describe('readOption', () => {
  const config = parseConfig('{ "onByDefault": false }', OPTIONS);

  it('returns the value of a known option', () => {
    expect(readOption(config, 'onByDefault')).toBe(false);
    expect(readOption(config, 'offByDefault')).toBe(false);
  });

  it('throws for an option that does not exist', () => {
    expect(() => readOption(config, 'typo')).toThrow('There is no autodev option "typo".');
  });
});

describe('parseSettings', () => {
  it('returns only the keys the file sets, with no defaults', () => {
    expect(parseSettings('{ "offByDefault": true }', OPTIONS, 'x.json')).toEqual({
      offByDefault: true,
    });
    expect(parseSettings(null, OPTIONS, 'x.json')).toEqual({});
  });

  it('names the file in its errors', () => {
    expect(() => parseSettings('{ "typo": true }', OPTIONS, 'autodev.local.json')).toThrow(
      'autodev.local.json has an unknown option "typo".',
    );
  });
});

describe('loadConfig (autodev.json with autodev.local.json on top)', () => {
  const MAIN = '{ "onByDefault": false }';

  it('uses autodev.json alone when there is no local file', () => {
    expect(loadConfig(MAIN, null, OPTIONS)).toEqual({
      config: { onByDefault: false, offByDefault: false },
      localKeys: [],
      warnings: [],
    });
  });

  it('applies the keys the local file sets on top, and records them', () => {
    expect(loadConfig(MAIN, '{ "offByDefault": true }', OPTIONS)).toEqual({
      config: { onByDefault: false, offByDefault: true },
      localKeys: ['offByDefault'],
      warnings: [],
    });
  });

  it('lets the local file set a key back to its default, which still counts as local', () => {
    const loaded = loadConfig(
      MAIN,
      '{ "$schema": "./autodev.schema.json", "onByDefault": true }',
      OPTIONS,
    );
    expect(loaded.config).toEqual({ onByDefault: true, offByDefault: false });
    expect(loaded.localKeys).toEqual(['onByDefault']);
  });

  it('applies the local file when autodev.json is missing', () => {
    expect(loadConfig(null, '{ "offByDefault": true }', OPTIONS).config).toEqual({
      onByDefault: true,
      offByDefault: true,
    });
  });

  it.each([
    ['an unknown key', '{ "typo": true }', 'autodev.local.json has an unknown option "typo".'],
    ['a value that is not a boolean', '{ "offByDefault": "yes" }', 'must be true or false'],
    ['text that is not JSON', '{ nope', 'autodev.local.json is not valid JSON'],
  ])('ignores a local file with %s, and warns', (_name, local, message) => {
    const loaded = loadConfig(MAIN, local, OPTIONS);
    expect(loaded.config).toEqual({ onByDefault: false, offByDefault: false });
    expect(loaded.localKeys).toEqual([]);
    expect(loaded.warnings).toHaveLength(1);
    expect(loaded.warnings[0]).toContain(message);
    expect(loaded.warnings[0]).toContain(
      "Ignoring autodev.local.json and using autodev.json alone until it's fixed.",
    );
  });

  it('ignores a local file it cannot read, and warns', () => {
    const loaded = loadConfig(MAIN, { error: 'EACCES' }, OPTIONS);
    expect(loaded.config.offByDefault).toBe(false);
    expect(loaded.warnings[0]).toContain("couldn't read autodev.local.json: EACCES.");
  });

  it('falls back to the defaults, ignoring the local file too, when autodev.json is invalid', () => {
    const loaded = loadConfig('{ "typo": true }', '{ "offByDefault": true }', OPTIONS);
    expect(loaded).toEqual({
      config: { onByDefault: true, offByDefault: false },
      localKeys: [],
      warnings: [
        'autodev.json has an unknown option "typo". Known options: onByDefault, offByDefault. ' +
          "Using the default options until it's fixed. autodev.local.json is ignored too.",
      ],
    });
  });

  it('falls back to the defaults when autodev.json cannot be read', () => {
    const loaded = loadConfig({ error: 'EACCES' }, null, OPTIONS);
    expect(loaded.config).toEqual(defaultConfig(OPTIONS));
    expect(loaded.warnings).toEqual([
      "couldn't read autodev.json: EACCES. Using the default options until it's fixed.",
    ]);
  });
});
