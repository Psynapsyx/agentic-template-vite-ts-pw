// Helpers for reading a gh command's arguments, shared by the hook's rules
// (rules.ts and merge.ts).
//
// This module must stay free of Node APIs and dependencies.

import { programName } from './shellCommand.ts';

/** The label that is the owner's approval for an agent to work an issue. */
export const AGENT_READY_LABEL = 'agent-ready';

/** The arguments after `gh` in a command, or null if it doesn't run gh. */
export function ghArgs(words: readonly string[]): readonly string[] | null {
  const index = words.findIndex((word) => programName(word) === 'gh');
  return index === -1 ? null : words.slice(index + 1);
}

/** The HTTP method gh api will use: -X if given, else POST if it sends fields. */
export function apiMethod(args: readonly string[]): string {
  const explicit = flagValues(args, ['--method', '-X'])[0];
  if (explicit !== undefined) return explicit.toUpperCase();
  const sendsFields = args.some((arg) =>
    ['--field', '--raw-field', '--input', '-f', '-F'].some(
      (flag) => arg === flag || arg.startsWith(flag.startsWith('--') ? `${flag}=` : flag),
    ),
  );
  return sendsFields ? 'POST' : 'GET';
}

/**
 * Every value given to any of the flags, in the forms gh accepts:
 * `--flag value`, `--flag=value`, `-f value`, `-fvalue` and `-f=value`.
 */
export function flagValues(args: readonly string[], flags: readonly string[]): string[] {
  const values: string[] = [];
  args.forEach((arg, index) => {
    for (const flag of flags) {
      const next = args[index + 1];
      if (arg === flag && next !== undefined) values.push(next);
      else if (arg.startsWith(`${flag}=`)) values.push(arg.slice(flag.length + 1));
      else if (!flag.startsWith('--') && arg.startsWith(flag) && arg.length > flag.length) {
        values.push(arg.slice(flag.length));
      }
    }
  });
  return values;
}
