// Checks that the docs and files the autodev options rely on stay in step
// with the options table. Options enforced by instructions have no code to
// test, so these tests make sure the instructions at least exist.
//
// Files are imported with Vite's ?raw suffix, not read with node:fs: scripts/
// is type-checked without Node's types (see git-commit.ts).
import { describe, expect, it } from 'vitest';
import configText from '../../autodev.json?raw';
import claudeMd from '../../CLAUDE.md?raw';
import agentsMd from '../../AGENTS.md?raw';
import autodevDoc from '../../docs/AUTODEV.md?raw';
import workIssue from '../../.claude/commands/work-issue.md?raw';
import bugSteps from '../../docs/BUG_STEPS.md?raw';
import spikeSteps from '../../docs/SPIKE_STEPS.md?raw';
import definitionOfDone from '../../docs/DEFINITION_OF_DONE.md?raw';
import prTemplate from '../../.github/pull_request_template.md?raw';
import bugTemplate from '../../.github/ISSUE_TEMPLATE/bug.yml?raw';
import spikeTemplate from '../../.github/ISSUE_TEMPLATE/spike.yml?raw';
import setupLabels from '../setup-labels.ps1?raw';
import gitignore from '../../.gitignore?raw';
import readOptionScript from './read-option.ts?raw';
import gateJobsScript from './gate-jobs.ts?raw';
import hookScript from './hook.ts?raw';
import { OPTIONS } from './options.ts';

describe('autodev options', () => {
  it.each(OPTIONS.map((option) => [option.key]))('%s is described in docs/AUTODEV.md', (key) => {
    expect(autodevDoc).toContain(`\`${key}\``);
  });

  it.each(OPTIONS.filter((option) => option.enforcedBy === 'instructions').map((o) => [o.key]))(
    '%s, enforced by instructions, is in AGENTS.md or /work-issue',
    (key) => {
      expect(`${agentsMd}\n${workIssue}`).toContain(`\`${key}\``);
    },
  );
});

// The settings this repo commits in autodev.json. Changing one is the owner's
// decision, so it takes a second, deliberate edit: change autodev.json and
// this table in the same PR. This repo sets agentMergesPrs to true on purpose;
// the template default, and what projects made from it start with, is false
// (see "Changing an option" in docs/AUTODEV.md). Projects made from it keep
// this test as it is and change only the values here.
// The Release PR resets the file to the defaults (#140), which also passes.
const COMMITTED_SETTINGS: Readonly<Record<string, boolean | number>> = {
  agentTicksCheckboxes: true,
  agentMovesBoardStatus: true,
  skipPlanApproval: true,
  agentCreatesIssues: true,
  agentFixesOwnPrs: true,
  parallelAgents: false,
  issueChangeFreedom: 3,
  agentMergesPrs: true,
  agentMergesReleasePr: false,
  reopenUntickedIssues: true,
  nudgeIssuesWithoutCheckboxes: true,
  deployOnMerge: true,
  autoMergeDependabot: true,
};

describe('the committed settings in autodev.json (#113)', () => {
  const config = JSON.parse(configText) as Record<string, unknown>;
  const { $schema, ...settings } = config;
  const optionKeys = OPTIONS.map((option) => option.key).sort();

  it('points at the schema', () => {
    expect($schema).toBe('./autodev.schema.json');
  });

  it('lists every option, and nothing else', () => {
    expect(Object.keys(settings).sort()).toEqual(optionKeys);
  });

  it('sets every option to a value of its own kind', () => {
    for (const option of OPTIONS) {
      const value = settings[option.key];
      expect(typeof value, `${option.key} is ${JSON.stringify(value)}`).toBe(typeof option.default);
    }
  });

  it('has a row in the table for every option, and nothing else', () => {
    expect(Object.keys(COMMITTED_SETTINGS).sort()).toEqual(optionKeys);
  });

  // The template's Release PR resets autodev.json to the defaults (#140), so a
  // file with every option at its default is allowed too.
  const atDefaults = OPTIONS.every((option) => settings[option.key] === option.default);

  it.each(optionKeys.map((key) => [key]))('%s matches the table in this test', (key) => {
    if (atDefaults) return;
    expect(
      settings[key],
      `autodev.json sets ${key} to ${JSON.stringify(settings[key])}, but COMMITTED_SETTINGS ` +
        `in scripts/autodev/docs.test.ts expects ${String(COMMITTED_SETTINGS[key])}. ` +
        'If the change is deliberate, update the table in the same PR.',
    ).toBe(COMMITTED_SETTINGS[key]);
  });

  it('docs/AUTODEV.md says to update the test table when changing a committed setting', () => {
    const changing = section(autodevDoc, 'Changing an option');
    expect(changing).toContain('`COMMITTED_SETTINGS`');
    expect(changing).toContain('scripts/autodev/docs.test.ts');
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
    ['AGENTS.md', agentsMd],
  ])('%s says never to remove a checkbox', (_name, text) => {
    expect(text).toContain('Never remove a checkbox');
  });

  it.each([
    ['4', 'Check for earlier work'],
    ['6', 'Open questions'],
  ])('step %s cited in AGENTS.md is "%s" in /work-issue', (step, heading) => {
    expect(agentsMd).toContain(`Step ${step} of \`.claude/commands/work-issue.md\``);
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
    const openThePr = section(workIssue, '8. Open the PR');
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

// The text of a "## " section, up to the next "## " heading.
function section(text: string, heading: string): string {
  const start = text.indexOf(`\n## ${heading}\n`);
  if (start === -1) return '';
  const end = text.indexOf('\n## ', start + 1);
  return text.slice(start, end === -1 ? undefined : end);
}

// The bug and spike steps moved out of work-issue.md into docs/ files (#155), so
// /work-issue loads them only for those issue types.
describe('bug and spike steps in docs/BUG_STEPS.md and docs/SPIKE_STEPS.md (#108, #155)', () => {
  const bugs = bugSteps;
  const spikes = spikeSteps;

  it.each([
    ['docs/BUG_STEPS.md', bugSteps, 'type:bug', bugTemplate],
    ['docs/SPIKE_STEPS.md', spikeSteps, 'type:spike', spikeTemplate],
  ])('%s is for the %s label the issue template adds', (_file, steps, label, template) => {
    expect(steps).toContain(`\`${label}\``);
    expect(template).toContain(`labels: ['${label}']`);
  });

  it('sends bugs and spikes to their sections before planning', () => {
    const plan = section(workIssue, '5. Plan');
    expect(plan).toContain('read `docs/BUG_STEPS.md` now');
    expect(plan).toContain('read `docs/SPIKE_STEPS.md` now');
    expect(workIssue).toContain('in `docs/BUG_STEPS.md` and `docs/SPIKE_STEPS.md`');
  });

  it('checks the bug report sections the template has, and stops if one is missing', () => {
    for (const field of ['Steps to reproduce', 'Expected result']) {
      expect(bugTemplate).toContain(`label: ${field}`);
      expect(bugs).toContain(`"${field}"`);
    }
    const check = bugs.slice(bugs.indexOf('### Check the report'), bugs.indexOf('### Reproduce'));
    expect(check).toContain('blocking question');
    expect(check).toContain('`needs-human`');
    expect(check).toContain('release the lock and stop');
  });

  it('reproduces a bug on main before fixing it, and stops if it cannot', () => {
    const reproduce = bugs.slice(
      bugs.indexOf('### Reproduce it on `main`'),
      bugs.indexOf('### Show'),
    );
    expect(reproduce).toContain("If you can't reproduce it, stop without changing code");
    expect(reproduce).toContain('blocking question');
    expect(reproduce).toContain('release the lock and stop');
  });

  it('pushes the failing test in its own commit and quotes the failure in the PR', () => {
    const show = bugs.slice(bugs.indexOf('### Show the failing test'));
    expect(show).toContain('Commit that test on its own, before any fix');
    expect(show).toContain('Wait for the check to fail');
    expect(show).toContain('"How it was tested"');
    expect(prTemplate).toContain('## How it was tested');
  });

  it("ticks the bug template's test box only with the failing-test evidence", () => {
    const box = 'A test reproduces the bug and now passes';
    expect(bugTemplate).toContain(`- [ ] ${box}`);
    expect(bugs).toContain(`"${box}" box only with that evidence`);
  });

  it('posts spike findings and a recommendation, and files follow-ups without agent-ready', () => {
    expect(spikes).toContain('**Post the findings** as a comment on the issue');
    expect(spikes).toContain('a recommendation');
    expect(spikes).toContain('`agentCreatesIssues`');
    expect(spikes).toContain('Never add `agent-ready`');
  });

  it('keeps a spike to the time box the template asks for', () => {
    expect(spikeTemplate).toContain('label: Time box');
    expect(spikes).toContain('"Time box"');
    expect(spikes).toContain('**Keep to the time box.**');
  });

  it('opens a spike PR only for something worth keeping, and otherwise hands back to the owner', () => {
    expect(spikes).toContain('**Open a PR only for something worth keeping**');
    expect(spikes).toContain('`spike/<number>-<slug>`');
    const noPr = spikes.slice(spikes.indexOf('**With nothing to keep, open no PR.**'));
    expect(noPr).toContain('Release the lock yourself');
    expect(noPr).toContain('add `needs-human`');
    expect(noPr).toContain('leave the issue open');
  });

  it('lists the spike with no PR among the times the agent releases the lock itself', () => {
    const release = workIssue.slice(workIssue.indexOf('**Release the lock yourself'));
    expect(release.slice(0, release.indexOf('\n'))).toContain('`docs/SPIKE_STEPS.md`');
  });

  it.each([
    ['AGENTS.md', agentsMd],
    ['docs/DEFINITION_OF_DONE.md', definitionOfDone],
  ])('%s says to push the failing test before the fix', (_name, text) => {
    expect(text).toMatch(/on its own|in its own commit/);
    expect(text).toContain('"How it was tested"');
  });

  it.each([
    ['AGENTS.md', agentsMd],
    ['docs/DEFINITION_OF_DONE.md', definitionOfDone],
  ])('%s describes spikes as findings, not a merged change', (_name, text) => {
    expect(text).toContain('findings, not a merged change');
    expect(text).toContain('`agentCreatesIssues`');
  });

  it('AGENTS.md points to the bug and spike steps', () => {
    expect(agentsMd).toContain('in [docs/BUG_STEPS.md](docs/BUG_STEPS.md)');
    expect(agentsMd).toContain('[docs/SPIKE_STEPS.md](docs/SPIKE_STEPS.md)');
  });
});

describe('the merge options (#96)', () => {
  const hookOptions = OPTIONS.filter((option) => option.enforcedBy === 'hook');

  it('are the hook-enforced options, both off by default', () => {
    expect(hookOptions.map((option) => [option.key, option.default])).toEqual([
      ['agentMergesPrs', false],
      ['agentMergesReleasePr', false],
    ]);
  });

  it.each(hookOptions.map((option) => [option.key]))(
    '%s has a rule in AGENTS.md and is described under "Merge options"',
    (key) => {
      expect(agentsMd).toContain(`\`${key}\` is \`false\``);
      expect(agentsMd).toContain(`\`${key}\` is \`true\``);
      expect(section(autodevDoc, 'Merge options')).toContain(`\`${key}\``);
    },
  );

  it('AGENTS.md no longer bans merging outright, but still bans editing the Release PR', () => {
    expect(agentsMd).not.toContain('never merge your own PR');
    expect(agentsMd).toContain('Never edit or close the Release PR');
  });

  it('docs/AUTODEV.md says how the two options combine', () => {
    const merge = section(autodevDoc, 'Merge options');
    expect(merge).toContain('### How they combine');
    expect(merge).toContain('`autorelease: pending`');
    expect(merge).toContain('`release-please--`');
  });

  it('/work-issue merges its own PR when agentMergesPrs is true and nothing blocks it', () => {
    const step = section(workIssue, '8. Open the PR');
    const merging = step.slice(step.indexOf('### Merging your own PR'));
    expect(step).toContain('as "Merging your own PR" below says');
    expect(merging).toContain("- **`agentMergesPrs` is `false`:** don't merge.");
    expect(merging).toContain('- **`agentMergesPrs` is `true`:** merge the PR yourself');
    for (const blocker of ['required check', "isn't a draft", '`needs-human`', 'review']) {
      expect(merging).toContain(blocker);
    }
    expect(merging).toContain("If anything is blocking it, don't merge");
    expect(agentsMd).toContain('`/work-issue` merges its own PR once nothing is blocking it');
  });
});

describe('no local override file (#139)', () => {
  it('is not mentioned in the docs or the agent instructions', () => {
    for (const text of [agentsMd, workIssue, autodevDoc, gitignore]) {
      expect(text).not.toContain('autodev.local.json');
    }
  });

  it('is not read by the hook or by the workflow scripts', () => {
    for (const script of [hookScript, readOptionScript, gateJobsScript]) {
      expect(script).not.toMatch(/autodev\.local|LOCAL_CONFIG_FILE/);
    }
  });

  it('AGENTS.md tells agents never to change autodev.json unless an issue asks, and that there are no overrides', () => {
    expect(agentsMd).toContain('Never create or change `autodev.json` unless an issue asks you to');
    expect(agentsMd).toContain('There are no local overrides.');
  });

  it('docs/AUTODEV.md says to change an option by committing, and that the template default differs from this repo', () => {
    const changing = section(autodevDoc, 'Changing an option');
    expect(changing).toContain('**There are no local overrides.**');
    expect(changing).toContain('commit a change to `autodev.json`');
    expect(changing).toContain('the template default is `false`');
    expect(changing).toContain('must carry the defaults');
  });

  it('docs/AUTODEV.md and AGENTS.md say how the reset to the defaults works (#140)', () => {
    const reset = section(autodevDoc, 'Resetting to the defaults');
    expect(reset).toContain('npm run autodev:defaults');
    expect(reset).toContain('commit the result to the Release PR branch');
    expect(reset).toContain('Autodev options at defaults');
    expect(agentsMd).toContain('npm run autodev:defaults');
  });
});

describe('merging right after a push (#115)', () => {
  it.each([
    ['AGENTS.md', agentsMd],
    ['/work-issue', section(workIssue, '8. Open the PR')],
  ])('%s says to merge with --match-head-commit and the latest commit', (_name, text) => {
    expect(text).toContain('--match-head-commit <SHA>');
    expect(text).toContain('headRefOid');
  });

  it('/work-issue says to wait for required checks that have not started yet', () => {
    expect(section(workIssue, '8. Open the PR')).toContain(
      'a required check may not have started yet',
    );
  });

  it('docs/AUTODEV.md describes both checks under "The conditions"', () => {
    const merge = section(autodevDoc, 'Merge options');
    const conditions = merge.slice(merge.indexOf('### The conditions'));
    expect(conditions).toContain('`--match-head-commit <SHA>`');
    expect(conditions).toContain('`-f sha=<SHA>`');
    expect(conditions).toContain('rules/branches/<base>');
    expect(conditions).toContain("A required check that hasn't reported");
  });
});

describe('the workflow options (#97)', () => {
  const workflowOptions = section(autodevDoc, 'Workflow options');

  it.each(OPTIONS.filter((option) => option.enforcedBy === 'workflow').map((o) => [o.key]))(
    '%s is described under "Workflow options"',
    (key) => {
      expect(workflowOptions).toContain(`| \`${key}\``);
    },
  );

  it('says nudges already posted are left alone when the nudge is off', () => {
    expect(workflowOptions).toContain('**Nudges already posted are left alone.**');
  });

  it('says a manual deploy always deploys', () => {
    expect(workflowOptions).toContain('**A manual deploy always deploys.**');
    expect(workflowOptions).toContain('`workflow_dispatch`');
  });

  it('says where each workflow reads its options from', () => {
    expect(workflowOptions).toContain('reads its options from the default branch');
    expect(workflowOptions).toContain('from the commit being deployed');
  });
});

describe('Dependabot auto-merge (#98)', () => {
  // A "### " section inside "Workflow options".
  const workflowOptions = section(autodevDoc, 'Workflow options');
  const heading = '\n### Dependabot auto-merge\n';
  const dependabot = workflowOptions.slice(Math.max(0, workflowOptions.indexOf(heading)));

  it('has its own section under "Workflow options"', () => {
    expect(workflowOptions).toContain(heading);
  });

  it('describes the option, the cooldown, the security-update exception and the risk that remains', () => {
    expect(dependabot).toContain('`autoMergeDependabot`');
    expect(dependabot).toContain('**The cooldown.**');
    expect(dependabot).toContain('**The cooldown is always on**');
    expect(dependabot).toContain('**Security updates skip the cooldown.**');
    expect(dependabot).toContain('**The risk that remains.**');
  });

  it('says the App details come from Dependabot secrets, and why not pull_request_target', () => {
    expect(dependabot).toContain("**It reads the App's details from Dependabot secrets.**");
    expect(dependabot).toContain('REPO_SETTINGS.md#dependabot-secrets');
    expect(dependabot).toContain('which GitHub blocks on public repos by default');
  });

  it('says major updates are left for the owner and why the App token is used', () => {
    expect(dependabot).toContain('**Major updates are left for the owner.**');
    expect(dependabot).toContain(
      '**Majors get their own PRs; groups only hold patch and minor updates.**',
    );
    expect(dependabot).toContain('`update-types: [minor, patch]`');
    expect(dependabot).toContain("**It merges with the release GitHub App's token**");
  });
});

describe('AGENTS.md and CLAUDE.md (#152)', () => {
  it('CLAUDE.md imports AGENTS.md', () => {
    expect(claudeMd).toMatch(/^@AGENTS\.md$/m);
  });

  it('CLAUDE.md keeps the Board link that board-status.yml reads', () => {
    expect(claudeMd).toMatch(
      /^- Board: https:\/\/github\.com\/(users|orgs)\/[^/]+\/projects\/\d+/m,
    );
  });

  it('AGENTS.md says the hook only gates Claude Code', () => {
    expect(agentsMd).toContain('not the Claude Code hook');
  });
});

// Agents load AGENTS.md and CLAUDE.md in every session and /work-issue each time
// it runs, so their size is a cost on every task (#148). The limits sit a little
// above the current sizes. If a change needs more room, first ask whether the
// text belongs in a doc that agents read only when they need it (as
// docs/PR_TITLES.md does), and say in the PR what was shortened to pay for it.
// Raise a limit only as a deliberate, reviewed edit.
describe('size of the files agents load (#148)', () => {
  const ALWAYS_LOADED_LIMIT = 19_500; // characters in AGENTS.md + CLAUDE.md
  const WORK_ISSUE_LIMIT = 19_000; // characters in .claude/commands/work-issue.md

  it('AGENTS.md and CLAUDE.md together stay under the limit', () => {
    expect(agentsMd.length + claudeMd.length).toBeLessThanOrEqual(ALWAYS_LOADED_LIMIT);
  });

  it('/work-issue stays under the limit', () => {
    expect(workIssue.length).toBeLessThanOrEqual(WORK_ISSUE_LIMIT);
  });
});
