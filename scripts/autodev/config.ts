// Loads autodev.json: parses it, checks it against the options table and fills
// in defaults. Used by the hook (hook.ts) and by workflows (read-option.ts).
//
// This module must stay free of Node APIs and dependencies: it's pure, so it's
// easy to test, and the entry points do the file reading.

import { OPTIONS, type OptionDefinition } from './options.ts';

/** The file's name, at the repo root. */
export const CONFIG_FILE = 'autodev.json';

/** Every option's value, by key, with defaults filled in. */
export type AutodevConfig = Readonly<Record<string, boolean>>;

/** autodev.json is invalid, or an option was asked for that doesn't exist. */
export class AutodevConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AutodevConfigError';
  }
}

/** Keys allowed in the file that aren't options. */
const NON_OPTION_KEYS = new Set(['$schema']);

/** Every option at its default value. */
export function defaultConfig(options: readonly OptionDefinition[] = OPTIONS): AutodevConfig {
  return Object.fromEntries(options.map((option) => [option.key, option.default]));
}

/**
 * Parses the text of autodev.json and applies defaults for missing keys.
 * `null` means the file doesn't exist, which means "all defaults".
 *
 * Throws AutodevConfigError if the text isn't a JSON object, has a key that
 * isn't an option, or has a value that isn't `true` or `false`.
 */
export function parseConfig(
  text: string | null,
  options: readonly OptionDefinition[] = OPTIONS,
): AutodevConfig {
  const config: Record<string, boolean> = defaultConfig(options);
  if (text === null) return config;

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new AutodevConfigError(`${CONFIG_FILE} is not valid JSON: ${detail}`);
  }

  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw new AutodevConfigError(`${CONFIG_FILE} must hold a JSON object.`);
  }

  const known = new Set(options.map((option) => option.key));
  for (const [key, value] of Object.entries(data)) {
    if (NON_OPTION_KEYS.has(key)) continue;
    if (!known.has(key)) {
      throw new AutodevConfigError(
        `${CONFIG_FILE} has an unknown option "${key}". ${knownKeysHint(options)}`,
      );
    }
    if (typeof value !== 'boolean') {
      throw new AutodevConfigError(
        `${CONFIG_FILE}: "${key}" must be true or false, not ${JSON.stringify(value)}.`,
      );
    }
    config[key] = value;
  }
  return config;
}

/**
 * Returns one option's value. Throws AutodevConfigError if there's no such
 * option, so a typo in a workflow fails loudly instead of reading `false`.
 */
export function readOption(config: AutodevConfig, key: string): boolean {
  const value = config[key];
  if (value === undefined) {
    throw new AutodevConfigError(`There is no autodev option "${key}".`);
  }
  return value;
}

function knownKeysHint(options: readonly OptionDefinition[]): string {
  return options.length === 0
    ? 'There are no options yet.'
    : `Known options: ${options.map((option) => option.key).join(', ')}.`;
}

/**
 * What the hook read from autodev.json: its text, `null` if it doesn't exist,
 * or an error message if it couldn't be read.
 */
export type FileRead = string | null | { readonly error: string };

/** The options the hook works with. */
export interface LoadedConfig {
  readonly config: AutodevConfig;
  /** Problems to show the owner, each a sentence or more. */
  readonly warnings: readonly string[];
}

/**
 * Loads the options for the hook from what it read of autodev.json: a missing
 * file means all defaults. An invalid or unreadable file also means all
 * defaults, with a warning, so a broken config always falls back to them.
 */
export function loadConfig(
  main: FileRead,
  options: readonly OptionDefinition[] = OPTIONS,
): LoadedConfig {
  try {
    return { config: parseConfig(textOf(main), options), warnings: [] };
  } catch (error) {
    return {
      config: defaultConfig(options),
      warnings: [`${messageOf(error)} Using the default options until it's fixed.`],
    };
  }
}

function textOf(read: FileRead): string | null {
  if (read === null || typeof read === 'string') return read;
  throw new AutodevConfigError(`couldn't read ${CONFIG_FILE}: ${read.error}.`);
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
