// Checks that the workflows gate their jobs on the workflow options (#97):
// each reads its options with gate-jobs.ts from a trusted ref, and each gated
// job needs the options job and checks its option. gate.test.ts covers what
// the helper reads and logs for each value.
//
// The workflows are read as text with Vite's ?raw suffix: the project has no
// YAML parser, so these tests look at each job's block of lines.
import { describe, expect, it } from 'vitest';
import issueChecklist from '../../.github/workflows/issue-checklist.yml?raw';
import deploy from '../../.github/workflows/deploy.yml?raw';
import { OPTIONS } from './options.ts';

// The lines of one job, from its id under `jobs:` to the next job's id.
function job(workflow: string, id: string): string {
  const lines = workflow.split(/\r?\n/);
  const start = lines.indexOf(`  ${id}:`);
  if (start === -1) return '';
  const end = lines.findIndex((line, i) => i > start && /^ {2}[a-z][\w-]*:$/.test(line));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

describe('the workflow options', () => {
  it('are the workflow-enforced options, all on by default', () => {
    expect(
      OPTIONS.filter((option) => option.enforcedBy === 'workflow').map((o) => [o.key, o.default]),
    ).toEqual([
      ['reopenUntickedIssues', true],
      ['nudgeIssuesWithoutCheckboxes', true],
      ['deployOnMerge', true],
    ]);
  });
});

describe('issue-checklist.yml', () => {
  const options = job(issueChecklist, 'options');

  it('reads both options from the default branch', () => {
    expect(options).toContain('ref: ${{ github.event.repository.default_branch }}');
    expect(options).toContain('node scripts/autodev/gate-jobs.ts');
    expect(options).toContain('reopenUntickedIssues \'the "Reopen if checkboxes are unticked"');
    expect(options).toContain(
      'nudgeIssuesWithoutCheckboxes \'the "Nudge if there are no checkboxes"',
    );
  });

  it.each([
    ['reopen-if-unticked', 'reopenUntickedIssues'],
    ['nudge-if-no-checkboxes', 'nudgeIssuesWithoutCheckboxes'],
  ])('%s is skipped unless %s is true', (id, option) => {
    const gated = job(issueChecklist, id);
    expect(gated).toContain('needs: options');
    expect(gated).toContain(`needs.options.outputs.${option} == 'true' &&`);
    expect(options).toContain(`${option}: \${{ steps.gate.outputs.${option} }}`);
  });

  it('keeps the nudge job from running at all when its option is off', () => {
    // An `||` at the top level of the condition would let the job run anyway.
    const condition = job(issueChecklist, 'nudge-if-no-checkboxes').match(
      /if: >-\n\s+(.+)\n\s+(.+)\n/,
    );
    expect(condition?.[1]).toBe("needs.options.outputs.nudgeIssuesWithoutCheckboxes == 'true' &&");
    expect(condition?.[2]).toMatch(/^\(.*\)$/);
  });
});

describe('deploy.yml', () => {
  const options = job(deploy, 'options');
  const build = job(deploy, 'build');

  it('reads deployOnMerge from the commit being deployed', () => {
    expect(options).toContain('ref: ${{ github.event.workflow_run.head_sha || github.sha }}');
    expect(options).toContain("node scripts/autodev/gate-jobs.ts deployOnMerge 'the deploy'");
  });

  it('only reads the option for runs after CI from main, not for forks', () => {
    expect(options).toContain("github.event.workflow_run.conclusion == 'success'");
    expect(options).toContain(
      'github.event.workflow_run.head_repository.full_name == github.repository',
    );
  });

  it('builds when deployOnMerge is true, or on a manual run whatever it says', () => {
    expect(build).toContain('needs: options');
    expect(build).toMatch(
      /if: >-\n\s+github\.event_name == 'workflow_dispatch' \|\|\n\s+needs\.options\.outputs\.deployOnMerge == 'true'\n/,
    );
  });

  it('deploys and smoke tests only after the build', () => {
    expect(job(deploy, 'deploy')).toContain('needs: build');
    expect(job(deploy, 'smoke')).toContain('needs: deploy');
  });
});
