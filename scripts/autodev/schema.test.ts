// Checks that autodev.schema.json, which editors use for autocomplete and
// validation, says the same as the options table, and that autodev.json loads.
import { describe, expect, it } from 'vitest';
import schema from '../../autodev.schema.json' with { type: 'json' };
import configText from '../../autodev.json?raw';
import { parseConfig } from './config.ts';
import { OPTIONS, type OptionDefinition } from './options.ts';

interface SchemaProperty {
  type?: unknown;
  default?: unknown;
  minimum?: unknown;
  maximum?: unknown;
  description?: unknown;
}

interface ConfigSchema {
  properties?: Record<string, SchemaProperty>;
  additionalProperties?: unknown;
}

/**
 * Lists every way the schema disagrees with the options table. Empty means
 * they match.
 */
function schemaMismatches(schema: ConfigSchema, options: readonly OptionDefinition[]): string[] {
  const problems: string[] = [];
  const { $schema, ...properties } = schema.properties ?? {};

  if ($schema?.type !== 'string') problems.push('"$schema" must be a string property');
  if (schema.additionalProperties !== false) problems.push('additionalProperties must be false');

  for (const option of options) {
    const property = properties[option.key];
    if (property === undefined) {
      problems.push(`${option.key}: missing from the schema`);
      continue;
    }
    const type = typeof option.default === 'boolean' ? 'boolean' : 'integer';
    if (property.type !== type) problems.push(`${option.key}: type must be "${type}"`);
    if (type === 'integer') {
      if (property.minimum !== option.min)
        problems.push(`${option.key}: minimum must be ${option.min}`);
      if (property.maximum !== option.max)
        problems.push(`${option.key}: maximum must be ${option.max}`);
    }
    if (property.default !== option.default) {
      problems.push(`${option.key}: default must be ${option.default}`);
    }
    if (property.description !== option.description) {
      problems.push(`${option.key}: description must match options.ts`);
    }
  }

  const keys = new Set(options.map((option) => option.key));
  for (const key of Object.keys(properties)) {
    if (!keys.has(key)) problems.push(`${key}: in the schema but not in options.ts`);
  }
  return problems;
}

describe('schemaMismatches', () => {
  const options: readonly OptionDefinition[] = [
    { key: 'a', default: true, description: 'A', enforcedBy: 'workflow' },
  ];
  const base = { $schema: { type: 'string' } };

  it('finds nothing when the schema matches', () => {
    const matching = {
      properties: { ...base, a: { type: 'boolean', default: true, description: 'A' } },
      additionalProperties: false,
    };
    expect(schemaMismatches(matching, options)).toEqual([]);
  });

  it('reports a wrong type, default and description', () => {
    const wrong = {
      properties: { ...base, a: { type: 'string', default: false, description: 'B' } },
      additionalProperties: false,
    };
    expect(schemaMismatches(wrong, options)).toEqual([
      'a: type must be "boolean"',
      'a: default must be true',
      'a: description must match options.ts',
    ]);
  });

  it('checks the type and range of a numeric option', () => {
    const numeric: readonly OptionDefinition[] = [
      { key: 'n', default: 3, min: 0, max: 5, description: 'N', enforcedBy: 'instructions' },
    ];
    const good = {
      properties: {
        ...base,
        n: { type: 'integer', minimum: 0, maximum: 5, default: 3, description: 'N' },
      },
      additionalProperties: false,
    };
    expect(schemaMismatches(good, numeric)).toEqual([]);
    const wrong = {
      properties: { ...base, n: { type: 'boolean', maximum: 9, default: 3, description: 'N' } },
      additionalProperties: false,
    };
    expect(schemaMismatches(wrong, numeric)).toEqual([
      'n: type must be "integer"',
      'n: minimum must be 0',
      'n: maximum must be 5',
    ]);
  });

  it('reports options missing from the schema and properties missing from the table', () => {
    const wrong = {
      properties: { ...base, b: { type: 'boolean', default: true, description: 'B' } },
      additionalProperties: false,
    };
    expect(schemaMismatches(wrong, options)).toEqual([
      'a: missing from the schema',
      'b: in the schema but not in options.ts',
    ]);
  });

  it('reports a schema that allows other keys', () => {
    expect(schemaMismatches({ properties: base }, [])).toEqual([
      'additionalProperties must be false',
    ]);
  });
});

describe('autodev.schema.json', () => {
  it('matches the options table in scripts/autodev/options.ts', () => {
    expect(schemaMismatches(schema as ConfigSchema, OPTIONS)).toEqual([]);
  });
});

describe('autodev.json', () => {
  it('loads without errors', () => {
    expect(() => parseConfig(configText)).not.toThrow();
  });
});
