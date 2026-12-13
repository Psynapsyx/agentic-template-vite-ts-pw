import { describe, expect, it } from 'vitest';
import {
  AutodevConfigError,
  defaultConfig,
  loadConfig,
  parseConfig,
  readOption,
} from './config.ts';
import type { OptionDefinition } from './options.ts';

// The real options table starts empty, so these tests use their own.
const OPTIONS: readonly OptionDefinition[] = [
  { key: 'onByDefault', default: true, description: 'On', enforcedBy: 'workflow' },
  { key: 'offByDefault', default: false, description: 'Off', enforcedBy: 'hook' },
];

const WITH_NUMBER: readonly OptionDefinition[] = [
  ...OPTIONS,
  { key: 'level', default: 3, min: 0, max: 5, description: 'Level', enforcedBy: 'instructions' },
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

  it('defaults a numeric option and accepts any whole number in its range', () => {
    expect(parseConfig(null, WITH_NUMBER).level).toBe(3);
    expect(parseConfig('{ "level": 0 }', WITH_NUMBER).level).toBe(0);
    expect(parseConfig('{ "level": 5 }', WITH_NUMBER).level).toBe(5);
  });

  it.each([['6'], ['-1'], ['2.5'], ['true'], ['"3"'], ['null']])(
    'rejects %s for a numeric option',
    (value) => {
      expect(() => parseConfig(`{ "level": ${value} }`, WITH_NUMBER)).toThrow(
        `autodev.json: "level" must be a whole number from 0 to 5, not ${value}.`,
      );
    },
  );

  it('rejects a number for an on/off option', () => {
    expect(() => parseConfig('{ "onByDefault": 1 }', WITH_NUMBER)).toThrow(
      'must be true or false, not 1.',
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

describe('loadConfig', () => {
  it('uses the values autodev.json sets, with defaults for the rest', () => {
    expect(loadConfig('{ "onByDefault": false }', OPTIONS)).toEqual({
      config: { onByDefault: false, offByDefault: false },
      warnings: [],
    });
  });

  it('uses the defaults when autodev.json is missing', () => {
    expect(loadConfig(null, OPTIONS)).toEqual({ config: defaultConfig(OPTIONS), warnings: [] });
  });

  it('falls back to the defaults, and warns, when autodev.json is invalid', () => {
    expect(loadConfig('{ "typo": true }', OPTIONS)).toEqual({
      config: { onByDefault: true, offByDefault: false },
      warnings: [
        'autodev.json has an unknown option "typo". Known options: onByDefault, offByDefault. ' +
          "Using the default options until it's fixed.",
      ],
    });
  });

  it('falls back to the defaults, and warns, when autodev.json cannot be read', () => {
    const loaded = loadConfig({ error: 'EACCES' }, OPTIONS);
    expect(loaded.config).toEqual(defaultConfig(OPTIONS));
    expect(loaded.warnings).toEqual([
      "couldn't read autodev.json: EACCES. Using the default options until it's fixed.",
    ]);
  });
});
