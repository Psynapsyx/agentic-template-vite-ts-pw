// Loads autodev.json: parses it, checks it against the options table and fills
// in defaults. Used by the hook (hook.ts) and by workflows (read-option.ts).
//
// The hook also applies autodev.local.json, the owner's uncommitted local
// overrides, on top (see loadConfig). Workflows never do: they read the
// committed file alone.
//
// This module must stay free of Node APIs and dependencies: it's pure, so it's
// easy to test, and the entry points do the file reading.

import { OPTIONS, type OptionDefinition } from './options.ts';

/** The file's name, at the repo root. */
export const CONFIG_FILE = 'autodev.json';

/** The local, uncommitted override file, at the repo root. Only the hook reads it. */
export const LOCAL_CONFIG_FILE = 'autodev.local.json';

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
  return { ...defaultConfig(options), ...parseSettings(text, options, CONFIG_FILE) };
}

/**
 * Parses the text of a settings file and returns only the keys it sets, with
 * no defaults. `null` means the file doesn't exist, which sets nothing.
 * Throws AutodevConfigError, naming `file`, as parseConfig describes.
 */
export function parseSettings(
  text: string | null,
  options: readonly OptionDefinition[],
  file: string,
): Record<string, boolean> {
  const config: Record<string, boolean> = {};
  if (text === null) return config;

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new AutodevConfigError(`${file} is not valid JSON: ${detail}`);
  }

  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw new AutodevConfigError(`${file} must hold a JSON object.`);
  }

  const known = new Set(options.map((option) => option.key));
  for (const [key, value] of Object.entries(data)) {
    if (NON_OPTION_KEYS.has(key)) continue;
    if (!known.has(key)) {
      throw new AutodevConfigError(
        `${file} has an unknown option "${key}". ${knownKeysHint(options)}`,
      );
    }
    if (typeof value !== 'boolean') {
      throw new AutodevConfigError(
        `${file}: "${key}" must be true or false, not ${JSON.stringify(value)}.`,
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
 * What the hook read from one file: its text, `null` if it doesn't exist, or
 * an error message if it couldn't be read.
 */
export type FileRead = string | null | { readonly error: string };

/** The options the hook works with, and where they came from. */
export interface LoadedConfig {
  readonly config: AutodevConfig;
  /** The keys whose value came from autodev.local.json. */
  readonly localKeys: readonly string[];
  /** Problems to show the owner, each a sentence or more. */
  readonly warnings: readonly string[];
}

/**
 * Combines autodev.json with the local overrides in autodev.local.json, as
 * the hook uses them:
 * - autodev.json missing: all defaults. Invalid or unreadable: all defaults,
 *   with a warning, and the local file is ignored too, so a broken config
 *   always falls back to the defaults.
 * - autodev.local.json missing: no overrides. Invalid or unreadable: a
 *   warning, and autodev.json is used alone.
 * - Otherwise each key the local file sets replaces autodev.json's value.
 */
export function loadConfig(
  main: FileRead,
  local: FileRead,
  options: readonly OptionDefinition[] = OPTIONS,
): LoadedConfig {
  let config: AutodevConfig;
  try {
    config = parseConfig(textOf(main, CONFIG_FILE), options);
  } catch (error) {
    const ignoring = local === null ? '' : ` ${LOCAL_CONFIG_FILE} is ignored too.`;
    return {
      config: defaultConfig(options),
      localKeys: [],
      warnings: [`${messageOf(error)} Using the default options until it's fixed.${ignoring}`],
    };
  }

  let overrides: Record<string, boolean>;
  try {
    overrides = parseSettings(textOf(local, LOCAL_CONFIG_FILE), options, LOCAL_CONFIG_FILE);
  } catch (error) {
    return {
      config,
      localKeys: [],
      warnings: [
        `${messageOf(error)} Ignoring ${LOCAL_CONFIG_FILE} and using ${CONFIG_FILE} alone until it's fixed.`,
      ],
    };
  }
  return { config: { ...config, ...overrides }, localKeys: Object.keys(overrides), warnings: [] };
}

function textOf(read: FileRead, file: string): string | null {
  if (read === null || typeof read === 'string') return read;
  throw new AutodevConfigError(`couldn't read ${file}: ${read.error}.`);
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
