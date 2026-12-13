// Gates workflow jobs on autodev options. A workflow's "options" job runs
// gate-jobs.ts, which uses these functions to read each option, set it as a
// step output for the gated job's `if`, and log which option skips which job.
// See "Workflow options" in docs/AUTODEV.md.
//
// This module must stay free of Node APIs and dependencies: it's pure, so it's
// easy to test, and gate-jobs.ts does the file reading and writing.

import { AutodevConfigError, CONFIG_FILE, readOption, type AutodevConfig } from './config.ts';

/** One option and what it gates, in words for the log, such as `the "Build" job`. */
export interface JobGate {
  readonly option: string;
  readonly gates: string;
}

/** What gate-jobs.ts writes. */
export interface GateResult {
  /** `option=true` or `option=false` lines, for $GITHUB_OUTPUT. */
  readonly outputs: readonly string[];
  /** Lines for the run's log. A skip is a notice, so it shows in the run's summary. */
  readonly log: readonly string[];
}

/**
 * Reads gate-jobs.ts's arguments: pairs of an option and what it gates.
 * Throws AutodevConfigError if they don't come in pairs.
 */
export function parseGateArgs(args: readonly string[]): JobGate[] {
  if (args.length === 0 || args.length % 2 !== 0) {
    throw new AutodevConfigError(
      'Usage: gate-jobs.ts <option> <what it gates> [<option> <what it gates> ...]',
    );
  }
  const gates: JobGate[] = [];
  for (let i = 0; i < args.length; i += 2) {
    gates.push({ option: args[i], gates: args[i + 1] });
  }
  return gates;
}

/**
 * Reads each gate's option from `config`. Throws AutodevConfigError for an
 * option that doesn't exist, so a typo fails the job instead of skipping it.
 */
export function gateJobs(config: AutodevConfig, gates: readonly JobGate[]): GateResult {
  const outputs: string[] = [];
  const log: string[] = [];
  for (const gate of gates) {
    const value = readOption(config, gate.option);
    if (typeof value !== 'boolean') {
      throw new AutodevConfigError(`${gate.option} is a number, so it can't gate a job.`);
    }
    outputs.push(`${gate.option}=${value}`);
    log.push(
      value
        ? `${gate.option} is true in ${CONFIG_FILE}: running ${gate.gates}.`
        : `::notice title=Skipped by an autodev option::${escapeData(
            `${gate.option} is false in ${CONFIG_FILE}: skipping ${gate.gates}.`,
          )}`,
    );
  }
  return { outputs, log };
}

// A workflow command's message must escape these, or GitHub reads them as
// part of the command.
function escapeData(text: string): string {
  return text.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
}
