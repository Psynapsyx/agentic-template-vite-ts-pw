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
import dependabotAutoMerge from '../../.github/workflows/dependabot-auto-merge.yml?raw';
import boardStatus from '../../.github/workflows/board-status.yml?raw';
import startDate from '../../.github/workflows/start-date.yml?raw';
import backfillStartDates from '../../.github/workflows/backfill-start-dates.yml?raw';
import dependabotConfig from '../../.github/dependabot.yml?raw';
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
      ['agentMovesBoardStatus', true],
      ['reopenUntickedIssues', true],
      ['nudgeIssuesWithoutCheckboxes', true],
      ['deployOnMerge', true],
      ['autoMergeDependabot', true],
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
    expect(options).toContain('ref: ${{ github.event.workflow_run.head_sha }}');
    expect(options).toContain("node scripts/autodev/gate-jobs.ts deployOnMerge 'the deploy'");
  });

  it('only reads the option for runs after CI from main, not for forks', () => {
    expect(options).toContain("github.event.workflow_run.conclusion == 'success'");
    expect(options).toContain(
      'github.event.workflow_run.head_repository.full_name == github.repository',
    );
  });

  it('builds only when deployOnMerge is true', () => {
    expect(build).toContain('needs: options');
    expect(build).toContain("if: needs.options.outputs.deployOnMerge == 'true'");
  });

  // A manual run could write the default branch's cache while running a
  // commit's code, which CodeQL reports as cache poisoning (#187).
  it('has no manual trigger and no npm cache, so it is not a cache poisoning target', () => {
    expect(deploy).not.toMatch(/^ {2}workflow_dispatch:/m);
    expect(deploy).not.toMatch(/^\s+cache:/m);
    expect(deploy.match(/^\s+package-manager-cache: false/gm)).toHaveLength(3);
  });

  it('deploys and smoke tests only after the build', () => {
    expect(job(deploy, 'deploy')).toContain('needs: build');
    expect(job(deploy, 'smoke')).toContain('needs: deploy');
  });
});

describe('dependabot-auto-merge.yml (#98)', () => {
  const options = job(dependabotAutoMerge, 'options');
  const autoMerge = job(dependabotAutoMerge, 'auto-merge');

  // GitHub blocks pull_request_target on public repos by default: the first
  // runs ended in "startup failure" (#98).
  it('runs on pull_request, not pull_request_target, and never checks out the PR', () => {
    expect(dependabotAutoMerge).toMatch(/^on:\r?\n {2}pull_request:/m);
    expect(dependabotAutoMerge).not.toMatch(/^ {2}pull_request_target:/m);
    expect(dependabotAutoMerge).not.toContain('github.event.pull_request.head.sha');
    expect(dependabotAutoMerge).not.toContain('github.head_ref');
    expect(autoMerge).not.toContain('actions/checkout');
  });

  it("only runs for Dependabot's own PRs from this repo, when Dependabot triggered the run", () => {
    expect(options).toContain("github.event.pull_request.user.login == 'dependabot[bot]' &&");
    expect(options).toContain("github.actor == 'dependabot[bot]' &&");
    expect(options).toContain('github.event.pull_request.head.repo.full_name == github.repository');
  });

  it('gets the App details from Dependabot secrets, the only secrets its runs can read', () => {
    expect(autoMerge).toContain('client-id: ${{ secrets.RELEASE_APP_CLIENT_ID }}');
    expect(autoMerge).toContain('private-key: ${{ secrets.RELEASE_APP_PRIVATE_KEY }}');
  });

  it('reads autoMergeDependabot from the default branch', () => {
    expect(options).toContain('ref: ${{ github.event.repository.default_branch }}');
    expect(options).toContain(
      `node scripts/autodev/gate-jobs.ts autoMergeDependabot 'the "Turn on auto-merge" job'`,
    );
    expect(options).toContain('autoMergeDependabot: ${{ steps.gate.outputs.autoMergeDependabot }}');
  });

  it('is skipped unless autoMergeDependabot is true', () => {
    expect(autoMerge).toContain('needs: options');
    expect(autoMerge).toMatch(/if: needs\.options\.outputs\.autoMergeDependabot == 'true'\r?\n/);
  });

  it('finds the update type with dependabot/fetch-metadata', () => {
    expect(autoMerge).toContain('uses: dependabot/fetch-metadata@v2');
  });

  it('turns on auto-merge only for patch and minor updates', () => {
    const appToken = autoMerge.slice(autoMerge.indexOf('id: app-token'));
    expect(appToken).toMatch(
      /if: >-\r?\n\s+steps\.metadata\.outputs\.update-type == 'version-update:semver-patch' \|\|\r?\n\s+steps\.metadata\.outputs\.update-type == 'version-update:semver-minor'\r?\n/,
    );
    expect(autoMerge).toContain("if: steps.app-token.outcome == 'success'");
    expect(autoMerge).not.toContain('semver-major');
  });

  it('squash-merges with the release App token, not GITHUB_TOKEN', () => {
    expect(autoMerge).toContain('uses: actions/create-github-app-token@v3');
    expect(autoMerge).toContain('GH_TOKEN: ${{ steps.app-token.outputs.token }}');
    expect(autoMerge).toContain('gh pr merge --auto --squash "$PR_URL"');
    expect(autoMerge).not.toMatch(/GH_TOKEN: \$\{\{ (secrets\.GITHUB_TOKEN|github\.token) \}\}/);
  });

  it('never bypasses the required checks', () => {
    expect(dependabotAutoMerge).not.toContain('--admin');
  });
});

describe('dependabot.yml (#98)', () => {
  // The lines of one update entry, from its package-ecosystem to the next.
  function ecosystem(name: string): string {
    const entries = dependabotConfig.split(/^ {2}- /m);
    return entries.find((entry) => entry.startsWith(`package-ecosystem: ${name}`)) ?? '';
  }

  it.each([['npm'], ['github-actions']])('%s updates wait 3 days after a release', (name) => {
    expect(ecosystem(name)).toMatch(/\n {4}cooldown:\r?\n {6}default-days: 3\r?\n/);
  });

  // A grouped PR counts as its biggest update, so a major in a group would
  // keep its patch and minor updates from auto-merging (#130).
  it('keeps major updates out of every group, so grouped PRs can auto-merge', () => {
    const lines = dependabotConfig.split(/\r?\n/);
    const groupsAt = lines.flatMap((line, i) => (line === '    groups:' ? [i] : []));
    const groups = groupsAt.flatMap((start) => {
      const end = lines.findIndex((line, i) => i > start && /^ {0,4}\S/.test(line));
      const block = lines.slice(start + 1, end === -1 ? undefined : end);
      const names = block.flatMap((line) => line.match(/^ {6}([\w-]+):$/)?.[1] ?? []);
      return names.map((name) => {
        const from = block.indexOf(`      ${name}:`);
        const to = block.findIndex((line, i) => i > from && /^ {6}[\w-]+:$/.test(line));
        return [name, block.slice(from, to === -1 ? undefined : to).join('\n')] as const;
      });
    });

    expect(groups.map(([name]) => name)).toEqual(['lint-tooling', 'dev-dependencies']);
    for (const [, group] of groups) {
      expect(group).toMatch(/\n {8}update-types: \[minor, patch\]$/m);
    }
  });

  it('no longer says nothing auto-merges', () => {
    expect(dependabotConfig).not.toContain('Nothing auto-merges');
    expect(dependabotConfig).toContain('autoMergeDependabot');
  });
});

describe('board-status.yml', () => {
  const options = job(boardStatus, 'options');
  const move = job(boardStatus, 'move');

  it('reads agentMovesBoardStatus from the default branch', () => {
    expect(options).toContain('ref: ${{ github.event.repository.default_branch }}');
    expect(options).toContain(
      "node scripts/autodev/gate-jobs.ts agentMovesBoardStatus 'the board moves'",
    );
    expect(options).toContain(
      'agentMovesBoardStatus: ${{ steps.gate.outputs.agentMovesBoardStatus }}',
    );
  });

  it('moves the card only when the option is true', () => {
    expect(move).toContain('needs: options');
    expect(move).toContain("needs.options.outputs.agentMovesBoardStatus == 'true'");
  });

  it('only reacts to the agent-working label and to PRs from this repo', () => {
    expect(options).toContain("github.event.label.name == 'agent-working'");
    expect(options).toContain('github.event.pull_request.head.repo.full_name == github.repository');
  });

  it('uses the BOARD_TOKEN secret, and warns instead of failing when it is missing', () => {
    expect(move).toContain('BOARD_TOKEN: ${{ secrets.BOARD_TOKEN }}');
    expect(move).toContain('github-token: ${{ secrets.BOARD_TOKEN }}');
    expect(move).toContain("if: env.BOARD_TOKEN == ''");
    expect(move).toContain('::warning::');
  });
});

describe('the Start date workflows', () => {
  it('board-status.yml sets the Start date when it moves an issue to In progress', () => {
    expect(boardStatus).toContain('setStartDateIfEmpty');
    expect(boardStatus).toContain('if (status === IN_PROGRESS)');
  });

  it('start-date.yml runs on the push that creates a branch, never on main', () => {
    expect(startDate).toContain('branches-ignore: [main]');
    expect(startDate).toContain('github.event.created == true');
  });

  it('start-date.yml reads the branch from the event, not from a shell command', () => {
    expect(startDate).toContain('context.ref');
    expect(startDate).not.toMatch(/run:.*github\.(ref|head_ref)/);
  });

  it('both new workflows use the BOARD_TOKEN secret with read-only contents', () => {
    for (const workflow of [startDate, backfillStartDates]) {
      expect(workflow).toContain('github-token: ${{ secrets.BOARD_TOKEN }}');
      expect(workflow).toContain('contents: read');
    }
  });

  it('start-date.yml warns instead of failing when BOARD_TOKEN is missing', () => {
    expect(startDate).toContain("if: env.BOARD_TOKEN == ''");
    expect(startDate).toContain('::warning::');
  });

  it('backfill-start-dates.yml is run by hand and defaults to a dry run', () => {
    expect(backfillStartDates).toContain('workflow_dispatch:');
    expect(backfillStartDates).not.toContain('push:');
    expect(backfillStartDates).toMatch(/dry_run:[\s\S]*default: true/);
  });
});
