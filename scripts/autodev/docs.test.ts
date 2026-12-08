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

describe('PR template', () => {
  it.each([['## Issue checkboxes'], ['## Open questions']])('has a "%s" section', (heading) => {
    expect(prTemplate).toContain(heading);
  });
});
