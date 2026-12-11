import { describe, expect, it } from 'vitest';
import { AutodevConfigError } from './config.ts';
import { findNonDefaults, formatNonDefaults, resetToDefaults } from './defaults.ts';
import { OPTIONS, type OptionDefinition } from './options.ts';

const TABLE: readonly OptionDefinition[] = [
  { key: 'onByDefault', default: true, description: 'On', enforcedBy: 'workflow' },
  { key: 'offByDefault', default: false, description: 'Off', enforcedBy: 'hook' },
];

const file = (values: Record<string, boolean>): string =>
  `${JSON.stringify({ $schema: './autodev.schema.json', ...values }, null, 2)}\n`;

describe('findNonDefaults', () => {
  it('finds nothing when every option is at its default', () => {
    expect(findNonDefaults(file({ onByDefault: true, offByDefault: false }), TABLE)).toEqual([]);
  });

  it('lists each option that differs, with its value and default', () => {
    expect(findNonDefaults(file({ onByDefault: false, offByDefault: true }), TABLE)).toEqual([
      { key: 'onByDefault', value: false, default: true },
      { key: 'offByDefault', value: true, default: false },
    ]);
  });

  it('counts a key left out, and a missing file, as the default', () => {
    expect(findNonDefaults('{ "offByDefault": false }', TABLE)).toEqual([]);
    expect(findNonDefaults(null, TABLE)).toEqual([]);
  });

  it('rejects an invalid file instead of guessing', () => {
    expect(() => findNonDefaults('{ nope', TABLE)).toThrow(AutodevConfigError);
  });
});

describe('resetToDefaults', () => {
  it('sets every option to its default, keeping $schema first', () => {
    const result = resetToDefaults(file({ onByDefault: false, offByDefault: true }), TABLE);
    expect(result.text).toBe(file({ onByDefault: true, offByDefault: false }));
    expect(result.changes).toEqual(['onByDefault: false -> true', 'offByDefault: true -> false']);
    expect(result.changed).toBe(true);
  });

  it('changes nothing in a file already at the defaults', () => {
    const text = file({ onByDefault: true, offByDefault: false });
    expect(resetToDefaults(text, TABLE)).toEqual({ text, changes: [], changed: false });
  });

  it('adds an option that was added to the table later', () => {
    const later: readonly OptionDefinition[] = [
      ...TABLE,
      { key: 'addedLater', default: true, description: 'New', enforcedBy: 'instructions' },
    ];
    const old = file({ onByDefault: true, offByDefault: false });
    const result = resetToDefaults(old, later);
    expect(JSON.parse(result.text)).toEqual({
      $schema: './autodev.schema.json',
      onByDefault: true,
      offByDefault: false,
      addedLater: true,
    });
    expect(result.changed).toBe(true);
    expect(result.changes).toEqual([]);
  });

  it('resets an option added later that the file sets to a non-default value', () => {
    const later: readonly OptionDefinition[] = [
      ...TABLE,
      { key: 'addedLater', default: false, description: 'New', enforcedBy: 'hook' },
    ];
    const result = resetToDefaults(
      file({ onByDefault: true, offByDefault: false, addedLater: true }),
      later,
    );
    expect(result.changes).toEqual(['addedLater: true -> false']);
  });

  it('creates the file when it is missing', () => {
    expect(resetToDefaults(null, TABLE).text).toBe(
      file({ onByDefault: true, offByDefault: false }),
    );
  });

  it('throws on an invalid file rather than overwriting it', () => {
    expect(() => resetToDefaults('{ "unknown": true }', TABLE)).toThrow(AutodevConfigError);
  });

  it('resets the real options table: one line per option, in table order', () => {
    const keys = Object.keys(JSON.parse(resetToDefaults(null).text));
    expect(keys).toEqual(['$schema', ...OPTIONS.map((option) => option.key)]);
  });
});

describe('formatNonDefaults', () => {
  it('names each option and tells the reader how to fix it', () => {
    const message = formatNonDefaults([{ key: 'agentMergesPrs', value: true, default: false }]);
    expect(message).toContain('agentMergesPrs is true, the default is false');
    expect(message).toContain('npm run autodev:defaults');
  });
});
