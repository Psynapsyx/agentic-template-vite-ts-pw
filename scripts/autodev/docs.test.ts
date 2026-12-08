// Checks that the docs and files the autodev options rely on stay in step
// with the options table. Options enforced by instructions have no code to
// test, so these tests make sure the instructions at least exist.
//
// Files are imported with Vite's ?raw suffix, not read with node:fs: scripts/
// is type-checked without Node's types (see git-commit.ts).
import { describe, expect, it } from 'vitest';
import configText from '../../autodev.json?raw';
import claudeMd from '../../CLAUDE.md?raw';
import autodevDoc from '../../docs/AUTODEV.md?raw';
import workIssue from '../../.claude/commands/work-issue.md?raw';
import prTemplate from '../../.github/pull_request_template.md?raw';
import setupLabels from '../setup-labels.ps1?raw';
import { OPTIONS } from './options.ts';

describe('autodev options', () => {
  it.each(OPTIONS.map((option) => [option.key]))('%s is described in docs/AUTODEV.md', (key) => {
    expect(autodevDoc).toContain(`\`${key}\``);
  });

  it.each(OPTIONS.filter((option) => option.enforcedBy === 'instructions').map((o) => [o.key]))(
    '%s, enforced by instructions, is in CLAUDE.md or /work-issue',
    (key) => {
      expect(`${claudeMd}\n${workIssue}`).toContain(`\`${key}\``);
    },
  );

  it('autodev.json lists every option at its default', () => {
    const config = JSON.parse(configText) as Record<string, unknown>;
    const expected = Object.fromEntries(OPTIONS.map((option) => [option.key, option.default]));
    expect(config).toEqual({ $schema: './autodev.schema.json', ...expected });
  });
});

describe('labels the agent workflow relies on', () => {
  it.each([['agent-ready'], ['agent-created'], ['agent-working'], ['needs-human']])(
    '%s is created by scripts/setup-labels.ps1',
    (label) => {
      expect(setupLabels).toContain(`Name = "${label}"`);
    },
  );
});

describe('issues worked before (#103)', () => {
  it('/work-issue has a step that checks for earlier work before planning', () => {
    const earlierWork = workIssue.indexOf('## 4. Check for earlier work');
    expect(earlierWork).toBeGreaterThan(-1);
    expect(earlierWork).toBeLessThan(workIssue.indexOf('## 5. Plan'));
    expect(workIssue).toContain('closedByPullRequestsReferences');
  });

  it.each([
    ['/work-issue', workIssue],
    ['CLAUDE.md', claudeMd],
  ])('%s says never to remove a checkbox', (_name, text) => {
    expect(text).toContain('Never remove a checkbox');
  });

  it.each([
    ['4', 'Check for earlier work'],
    ['6', 'Open questions'],
  ])('step %s cited in CLAUDE.md is "%s" in /work-issue', (step, heading) => {
    expect(claudeMd).toContain(`Step ${step} of \`.claude/commands/work-issue.md\``);
    expect(workIssue).toContain(`## ${step}. ${heading}`);
  });
});

describe('PR template', () => {
  it.each([['## Issue checkboxes'], ['## Open questions']])('has a "%s" section', (heading) => {
    expect(prTemplate).toContain(heading);
  });
});

describe('the agent-working lock lasts until the PR closes (#105)', () => {
  it('/work-issue keeps the lock after opening the PR', () => {
    const openThePr = workIssue.slice(workIssue.indexOf('## 8. Open the PR'));
    expect(openThePr).toContain("Keep the lock: don't remove `agent-working`");
    expect(openThePr).not.toContain('Release the lock');
  });

  it('/work-issue still releases the lock itself when it stops without a PR', () => {
    expect(workIssue).toContain('Release the lock yourself whenever you stop without opening a PR');
    expect(workIssue).toContain('--remove-label agent-working');
  });

  it('the stale-lock check counts an open PR as activity', () => {
    expect(workIssue).toContain('gh pr list --state open');
    expect(workIssue).toContain('An open PR counts as activity');
  });

  it('describes the label as "an agent has this issue"', () => {
    expect(setupLabels).toContain('Description = "An agent has this issue"');
    expect(autodevDoc).toContain('("An agent has this issue")');
    expect(`${setupLabels}\n${autodevDoc}\n${workIssue}`).not.toContain('right now');
  });

  it.each([
    ['docs/AUTODEV.md', autodevDoc],
    ['CLAUDE.md', claudeMd],
    ['/work-issue', workIssue],
  ])('%s names the workflow that removes the lock', (_name, text) => {
    expect(text).toContain('agent-lock');
  });
});
