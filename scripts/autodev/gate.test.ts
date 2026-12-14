import { describe, expect, it } from 'vitest';
import { AutodevConfigError, parseConfig } from './config.ts';
import { gateJobs, parseGateArgs } from './gate.ts';

describe('parseGateArgs', () => {
  it('reads pairs of an option and what it gates', () => {
    expect(parseGateArgs(['a', 'the "A" job', 'b', 'the deploy'])).toEqual([
      { option: 'a', gates: 'the "A" job' },
      { option: 'b', gates: 'the deploy' },
    ]);
  });

  it.each([[[]], [['a']], [['a', 'the "A" job', 'b']]])(
    'rejects arguments that are not pairs: %j',
    (args) => {
      expect(() => parseGateArgs(args)).toThrow(AutodevConfigError);
    },
  );
});

// The workflow options, read from autodev.json text as a workflow reads it.
describe.each([
  ['reopenUntickedIssues', 'the "Reopen if checkboxes are unticked" job'],
  ['nudgeIssuesWithoutCheckboxes', 'the "Nudge if there are no checkboxes" job'],
  ['deployOnMerge', 'the deploy'],
])('gating on %s', (option, gates) => {
  it('runs the job by default, when autodev.json leaves the option out', () => {
    expect(gateJobs(parseConfig('{}'), [{ option, gates }])).toEqual({
      outputs: [`${option}=true`],
      log: [`${option} is true in autodev.json: running ${gates}.`],
    });
  });

  it('runs the job when the option is true', () => {
    const config = parseConfig(JSON.stringify({ [option]: true }));
    expect(gateJobs(config, [{ option, gates }]).outputs).toEqual([`${option}=true`]);
  });

  it('skips the job when the option is false, with a notice naming the option', () => {
    const config = parseConfig(JSON.stringify({ [option]: false }));
    expect(gateJobs(config, [{ option, gates }])).toEqual({
      outputs: [`${option}=false`],
      log: [
        `::notice title=Skipped by an autodev option::${option} is false in autodev.json: skipping ${gates}.`,
      ],
    });
  });
});

describe('gateJobs', () => {
  it('reads each option on its own', () => {
    const config = parseConfig('{ "reopenUntickedIssues": false }');
    const result = gateJobs(config, [
      { option: 'reopenUntickedIssues', gates: 'reopening' },
      { option: 'nudgeIssuesWithoutCheckboxes', gates: 'nudging' },
    ]);
    expect(result.outputs).toEqual([
      'reopenUntickedIssues=false',
      'nudgeIssuesWithoutCheckboxes=true',
    ]);
  });

  it('fails on an option that does not exist, instead of skipping the job', () => {
    expect(() => gateJobs(parseConfig(null), [{ option: 'deployOnMerj', gates: 'x' }])).toThrow(
      'There is no autodev option "deployOnMerj".',
    );
  });

  it('escapes characters that would break the notice', () => {
    const config = parseConfig('{ "deployOnMerge": false }');
    const [line] = gateJobs(config, [{ option: 'deployOnMerge', gates: '100%\nof it' }]).log;
    expect(line).toContain('skipping 100%25%0Aof it.');
  });
});

describe('gating on a numeric option', () => {
  it("refuses, because a number can't switch a job on or off", () => {
    expect(() =>
      gateJobs(parseConfig('{}'), [{ option: 'issueChangeFreedom', gates: 'a job' }]),
    ).toThrow(AutodevConfigError);
  });
});
