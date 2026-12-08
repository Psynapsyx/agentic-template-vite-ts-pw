import { describe, expect, it } from 'vitest';
import { defaultConfig } from './config.ts';
import {
  isReleasePr,
  lookUpPullRequest,
  parseMergeCommand,
  requiredChecksFromRules,
  withTimeBudget,
  type GhRunner,
  type PullRequestInfo,
} from './merge.ts';
import { evaluate, RULES } from './rules.ts';
import { simpleCommands } from './shellCommand.ts';

/** A PR as the fake gh reports it. */
interface FakePr {
  number: number;
  isDraft: boolean;
  labels: string[];
  headRefName: string;
  headRefOid: string;
  /** The checks the branch rules require. null makes the rules lookup fail. */
  required: string[] | null;
  /** The checks on the latest commit. null makes `gh pr checks` fail, as gh does with none. */
  checks: { name: string; bucket: string }[] | null;
  closes: { number: number; labels: string[] }[];
}

const SHA = '0123456789abcdef0123456789abcdef01234567';
const REQUIRED = ['Lint, test and build', 'Conventional Commit title'];

const PASSING = [
  { name: 'Lint, test and build', bucket: 'pass' },
  { name: 'Conventional Commit title', bucket: 'pass' },
];

const normalPr: FakePr = {
  number: 42,
  isDraft: false,
  labels: [],
  headRefName: 'feat/12-search-box',
  headRefOid: SHA,
  required: REQUIRED,
  checks: PASSING,
  closes: [{ number: 12, labels: ['type:story', 'agent-ready'] }],
};

const releasePr: FakePr = {
  number: 42,
  isDraft: false,
  labels: ['autorelease: pending'],
  headRefName: 'release-please--branches--main--components--app',
  headRefOid: SHA,
  required: REQUIRED,
  checks: PASSING,
  closes: [],
};

/** A gh that answers the lookups merge.ts makes, and records each call. */
function fakeGh(pr: FakePr) {
  const calls: string[][] = [];
  const run: GhRunner = (args) => {
    calls.push([...args]);
    const [group, action] = args;
    if (group === 'pr' && action === 'view') {
      return JSON.stringify({
        number: pr.number,
        isDraft: pr.isDraft,
        labels: pr.labels.map((name) => ({ name })),
        headRefName: pr.headRefName,
        headRefOid: pr.headRefOid,
        baseRefName: 'main',
        closingIssuesReferences: pr.closes.map((issue) => ({
          number: issue.number,
          url: `https://github.com/o/r/issues/${issue.number}`,
        })),
      });
    }
    if (group === 'pr' && action === 'checks') {
      if (pr.checks === null) throw new Error('no checks reported');
      return JSON.stringify(pr.checks);
    }
    if (group === 'api' && action?.endsWith('/rules/branches/main')) {
      if (pr.required === null) throw new Error('HTTP 404: Not Found');
      // Like the real API: other rules too, and each required check as a context.
      return JSON.stringify([
        { type: 'deletion' },
        {
          type: 'required_status_checks',
          parameters: { required_status_checks: pr.required.map((context) => ({ context })) },
        },
      ]);
    }
    if (group === 'issue' && action === 'view') {
      const issue = pr.closes.find((candidate) => args[2]?.endsWith(`/${candidate.number}`));
      if (issue === undefined) throw new Error(`no such issue: ${args[2]}`);
      return JSON.stringify({ labels: issue.labels.map((name) => ({ name })) });
    }
    throw new Error(`unexpected gh call: ${args.join(' ')}`);
  };
  return { run, calls };
}

const PR_MERGE = `gh pr merge 42 --squash --match-head-commit ${SHA}`;
const API_MERGE = `gh api -X PUT repos/o/r/pulls/42/merge -f merge_method=squash -f sha=${SHA}`;

function decide(command: string, pr: FakePr, options: Record<string, boolean> = {}) {
  const config = { ...defaultConfig(), agentMergesPrs: true, ...options };
  return evaluate(command, config, RULES, fakeGh(pr).run);
}

describe('the merge options', () => {
  it('both default to false', () => {
    expect(defaultConfig()).toMatchObject({ agentMergesPrs: false, agentMergesReleasePr: false });
  });

  // Every combination of the two options, for a normal PR and the Release PR,
  // in both forms of merge command.
  describe.each([
    ['gh pr merge', PR_MERGE],
    ['gh api', API_MERGE],
  ])('with %s', (_form, command) => {
    it.each([
      // agentMergesPrs, agentMergesReleasePr, PR, expected result, blocking rule
      [false, false, 'a normal PR', 'block', 'agentMergesPrs'],
      [false, true, 'a normal PR', 'block', 'agentMergesPrs'],
      [true, false, 'a normal PR', 'allow', undefined],
      [true, true, 'a normal PR', 'allow', undefined],
      [false, false, 'the Release PR', 'block', 'agentMergesPrs'],
      [false, true, 'the Release PR', 'block', 'agentMergesPrs'],
      [true, false, 'the Release PR', 'block', 'agentMergesReleasePr'],
      [true, true, 'the Release PR', 'allow', undefined],
    ] as const)(
      'agentMergesPrs %s, agentMergesReleasePr %s, merging %s: %s',
      (agentMergesPrs, agentMergesReleasePr, which, action, ruleId) => {
        const pr = which === 'a normal PR' ? normalPr : releasePr;
        const config = { ...defaultConfig(), agentMergesPrs, agentMergesReleasePr };
        const decision = evaluate(command, config, RULES, fakeGh(pr).run);
        expect(decision.action).toBe(action);
        if (decision.action === 'block') expect(decision.ruleId).toBe(ruleId);
      },
    );
  });

  it('blocks without looking the PR up while agentMergesPrs is false', () => {
    const gh = fakeGh(normalPr);
    const decision = evaluate(PR_MERGE, defaultConfig(), RULES, gh.run);
    expect(decision).toEqual({
      action: 'block',
      ruleId: 'agentMergesPrs',
      decidedBy: ['agentMergesPrs'],
      reason:
        'Blocked by the autodev option "agentMergesPrs", which is false. The owner merges PRs. ' +
        'Tell the owner the PR is ready for review. To allow this, the owner can set ' +
        '"agentMergesPrs": true in autodev.json. See docs/AUTODEV.md.',
    });
    expect(gh.calls).toEqual([]);
  });

  it('names the Release PR and what merging it does when agentMergesReleasePr blocks it', () => {
    const decision = decide(PR_MERGE, releasePr);
    expect(decision.action === 'block' && decision.reason).toContain(
      'PR #42 is the Release PR: merging it publishes a version, a tag and a GitHub release.',
    );
  });

  it.each([
    ['a normal PR', normalPr, {}, ['agentMergesPrs']],
    ['the Release PR', releasePr, {}, ['agentMergesPrs', 'agentMergesReleasePr']],
    [
      'the Release PR, allowed',
      releasePr,
      { agentMergesReleasePr: true },
      ['agentMergesPrs', 'agentMergesReleasePr'],
    ],
    ['a PR that fails a condition', { ...normalPr, isDraft: true }, {}, ['agentMergesPrs']],
  ])('names the options that decided a merge of %s', (_name, pr, options, decidedBy) => {
    expect(decide(PR_MERGE, pr, options).decidedBy).toEqual(decidedBy);
  });

  it('blocks merges hidden in a longer command line', () => {
    const command = 'gh pr view 42 && bash -c "gh pr merge 42 --squash"';
    expect(evaluate(command, defaultConfig(), RULES, fakeGh(normalPr).run).action).toBe('block');
  });

  it('blocks when no gh runner is given', () => {
    const decision = evaluate(PR_MERGE, { ...defaultConfig(), agentMergesPrs: true });
    expect(decision.action === 'block' && decision.reason).toContain(
      "the hook couldn't look the PR up to check it (no gh runner was given)",
    );
  });
});

describe('when agentMergesPrs is true, an agent may merge only', () => {
  function unmet(command: string, pr: FakePr, options: Record<string, boolean> = {}) {
    const decision = decide(command, pr, options);
    expect(decision.action).toBe('block');
    return decision.action === 'block' ? decision.reason : '';
  }

  it('with --squash', () => {
    expect(unmet('gh pr merge 42', normalPr)).toContain('it must use --squash');
    expect(unmet('gh pr merge 42 --merge', normalPr)).toContain('it must use --squash');
    expect(unmet('gh pr merge 42 --rebase', normalPr)).toContain('it must use --squash');
    expect(decide(`gh pr merge 42 -s --match-head-commit ${SHA}`, normalPr).action).toBe('allow');
  });

  it('with merge_method=squash in the gh api form', () => {
    expect(unmet('gh api -X PUT repos/o/r/pulls/42/merge', normalPr)).toContain(
      'merge_method=squash',
    );
    expect(
      unmet('gh api -X PUT repos/o/r/pulls/42/merge -f merge_method=merge', normalPr),
    ).toContain('merge_method=squash');
    expect(
      decide(
        `gh api repos/o/r/pulls/42/merge -X PUT -F merge_method=squash -f sha=${SHA}`,
        normalPr,
      ).action,
    ).toBe('allow');
  });

  it.each([
    ['--admin', 'gh pr merge 42 --squash --admin', 'bypasses the branch rules'],
    ['--auto', 'gh pr merge 42 --squash --auto', 'merges later without checking'],
    [
      'gh api --input',
      'gh api -X PUT repos/o/r/pulls/42/merge --input body.json',
      'sends fields the hook cannot check',
    ],
    [
      'a GraphQL merge',
      `gh api graphql -f query='mutation { mergePullRequest(input: {pullRequestId: "PR_1", mergeMethod: SQUASH}) { clientMutationId } }'`,
      'a GraphQL merge mutation',
    ],
    [
      'GraphQL auto-merge',
      `gh api graphql -f query='mutation { enablePullRequestAutoMerge(input: {pullRequestId: "PR_1"}) { clientMutationId } }'`,
      'a GraphQL merge mutation',
    ],
  ])('never with %s', (_name, command, message) => {
    expect(unmet(command, normalPr)).toContain(message);
  });

  it('a PR that is not a draft', () => {
    expect(unmet(PR_MERGE, { ...normalPr, isDraft: true })).toContain('PR #42 is a draft');
    expect(
      unmet(PR_MERGE, { ...releasePr, isDraft: true }, { agentMergesReleasePr: true }),
    ).toContain('PR #42 is a draft');
  });

  it.each([
    ['failed', 'fail'],
    ['still running', 'pending'],
    ['cancelled', 'cancel'],
    ['skipped', 'skipping'],
  ])('a PR whose required checks have passed, not %s', (_name, bucket) => {
    const checks = [PASSING[0]!, { name: 'Conventional Commit title', bucket }];
    expect(unmet(PR_MERGE, { ...normalPr, checks })).toContain(
      `required checks that haven't passed: Conventional Commit title (${bucket})`,
    );
  });

  // #115: right after a push, a required check may not have started yet.
  it('a PR where every check the branch rules require has reported and passed', () => {
    const onlyTitle = [{ name: 'Conventional Commit title', bucket: 'pass' }];
    expect(unmet(PR_MERGE, { ...normalPr, checks: onlyTitle })).toContain(
      "required checks that haven't passed: Lint, test and build (not reported yet)",
    );
    expect(unmet(PR_MERGE, { ...normalPr, checks: null })).toContain(
      'Lint, test and build (not reported yet), Conventional Commit title (not reported yet)',
    );
  });

  it('ignores checks the branch rules do not require', () => {
    const extra = [...PASSING, { name: 'Deploy preview', bucket: 'fail' }];
    expect(decide(PR_MERGE, { ...normalPr, checks: extra }).action).toBe('allow');
  });

  it('a PR whose required check passed in every run reported for it', () => {
    const rerun = [...PASSING, { name: 'Lint, test and build', bucket: 'fail' }];
    expect(unmet(PR_MERGE, { ...normalPr, checks: rerun })).toContain(
      'Lint, test and build (fail)',
    );
  });

  it('a PR whose branch rules could be read', () => {
    expect(unmet(PR_MERGE, { ...normalPr, required: null })).toContain(
      "the hook couldn't read the required checks from the branch rules (HTTP 404: Not Found)",
    );
  });

  it('a PR whose branch rules require checks', () => {
    expect(unmet(PR_MERGE, { ...normalPr, required: [] })).toContain(
      'the branch rules require no checks',
    );
  });

  it.each([
    ['gh pr merge', 'gh pr merge 42 --squash', `--match-head-commit ${SHA}`],
    ['gh api', 'gh api -X PUT repos/o/r/pulls/42/merge -f merge_method=squash', `-f sha=${SHA}`],
  ])('naming the latest commit, with %s', (_form, command, how) => {
    expect(unmet(command, normalPr)).toContain(`it must name the PR's latest commit, with ${how}`);
  });

  it.each([
    ['an older commit', 'fedcba9876543210fedcba9876543210fedcba98'],
    ['a short SHA', SHA.slice(0, 7)],
  ])('not naming %s', (_name, commit) => {
    expect(unmet(`gh pr merge 42 --squash --match-head-commit ${commit}`, normalPr)).toContain(
      `it names commit ${commit}, but the PR's latest commit is ${SHA}`,
    );
    expect(
      unmet(
        `gh api -X PUT repos/o/r/pulls/42/merge -f merge_method=squash -f sha=${commit}`,
        normalPr,
      ),
    ).toContain(`it names commit ${commit}`);
  });

  it('accepts the commit in any letter case', () => {
    const command = `gh pr merge 42 --squash --match-head-commit=${SHA.toUpperCase()}`;
    expect(decide(command, normalPr).action).toBe('allow');
  });

  it('the Release PR only once its required checks have passed too', () => {
    const checks = [{ name: 'Lint, test and build', bucket: 'fail' }];
    expect(unmet(PR_MERGE, { ...releasePr, checks }, { agentMergesReleasePr: true })).toContain(
      "required checks that haven't passed",
    );
  });

  it('a normal PR that closes an agent-ready issue', () => {
    const message = `PR #42 doesn't close an issue with the "agent-ready" label`;
    expect(unmet(PR_MERGE, { ...normalPr, closes: [] })).toContain(message);
    expect(
      unmet(PR_MERGE, { ...normalPr, closes: [{ number: 12, labels: ['type:story'] }] }),
    ).toContain(message);
    const twoIssues = [
      { number: 11, labels: [] },
      { number: 12, labels: ['agent-ready'] },
    ];
    expect(decide(PR_MERGE, { ...normalPr, closes: twoIssues }).action).toBe('allow');
  });

  it('lists every condition that is not met', () => {
    const reason = unmet('gh pr merge 42', { ...normalPr, isDraft: true, closes: [] });
    expect(reason).toContain(
      `Not met: it must use --squash; it must name the PR's latest commit, with --match-head-commit ${SHA}; ` +
        `PR #42 is a draft; PR #42 doesn't close an issue`,
    );
  });

  it('a PR the hook could look up', () => {
    const failing: GhRunner = () => {
      throw new Error('gh: not logged in');
    };
    const config = { ...defaultConfig(), agentMergesPrs: true };
    const decision = evaluate(PR_MERGE, config, RULES, failing);
    expect(decision).toMatchObject({ action: 'block', ruleId: 'merge-conditions' });
    expect(decision.action === 'block' && decision.reason).toContain('gh: not logged in');
  });
});

describe('isReleasePr', () => {
  const info = (labels: string[], headRefName: string): PullRequestInfo => ({
    number: 1,
    isDraft: false,
    labels,
    headRefName,
    headRefOid: SHA,
    requiredCheckNames: [],
    checks: [],
    closingIssues: [],
  });

  it('recognises the Release PR by its autorelease: pending label', () => {
    expect(isReleasePr(info(['autorelease: pending'], 'some-branch'))).toBe(true);
  });

  it('recognises the Release PR by its release-please-- head branch', () => {
    expect(isReleasePr(info([], 'release-please--branches--main'))).toBe(true);
  });

  it('does not count a PR that only mentions release-please', () => {
    expect(isReleasePr(info(['autorelease: tagged'], 'chore/9-release-please--docs'))).toBe(false);
  });
});

describe('parseMergeCommand', () => {
  const parse = (command: string) => parseMergeCommand(simpleCommands(command)[0] ?? []);

  it.each([
    ['a number', 'gh pr merge 42 --squash', '42', null],
    ['no PR (the current branch)', 'gh pr merge --squash', null, null],
    [
      'a URL',
      'gh pr merge https://github.com/o/r/pull/42 -s',
      'https://github.com/o/r/pull/42',
      null,
    ],
    ['a branch', 'gh pr merge feat/12-x --squash', 'feat/12-x', null],
    ['--repo', 'gh pr merge --repo o/r 42 --squash', '42', 'o/r'],
    ['-R', 'gh pr merge -R o/r --squash 42', '42', 'o/r'],
    ['--subject and --body', 'gh pr merge --subject "a b" --body x 42 -s', '42', null],
    ['gh api', 'gh api -X PUT repos/o/r/pulls/42/merge', '42', 'o/r'],
    ['gh api with a leading /', 'gh api --method PUT /repos/o/r/pulls/42/merge', '42', 'o/r'],
    ['gh api placeholders', 'gh api -X PUT repos/{owner}/{repo}/pulls/42/merge', '42', null],
    [
      'gh api with the full URL',
      'gh api -X PUT https://api.github.com/repos/o/r/pulls/42/merge',
      '42',
      'o/r',
    ],
    [
      'gh api sending fields (POST)',
      'gh api repos/o/r/pulls/42/merge -f merge_method=squash',
      '42',
      'o/r',
    ],
  ])('reads the PR from %s', (_name, command, pr, repo) => {
    expect(parse(command)).toMatchObject({ pr, repo });
  });

  it.each([
    ['other gh pr commands', 'gh pr view 42'],
    ['gh pr create', 'gh pr create --title "merge this" --body x'],
    ['turning auto-merge off', 'gh pr merge 42 --disable-auto'],
    ['gh api reads of the merge endpoint', 'gh api repos/o/r/pulls/42/merge'],
    ['gh api -X GET', 'gh api -X GET repos/o/r/pulls/42/merge'],
    ['other gh api writes', 'gh api -X PATCH repos/o/r/pulls/42 -f title=x'],
    ['GraphQL queries', `gh api graphql -f query='query { viewer { login } }'`],
    ['git merge', 'git merge origin/main'],
  ])('ignores %s', (_name, command) => {
    expect(parse(command)).toBeNull();
  });
});

describe('lookUpPullRequest', () => {
  it('looks up the PR, its base branch rules, its checks and closing issues', () => {
    const gh = fakeGh(normalPr);
    const command = parseMergeCommand(simpleCommands('gh pr merge feat/12-x -R o/r -s')[0]!)!;
    expect(lookUpPullRequest(command, gh.run)).toEqual({
      number: 42,
      isDraft: false,
      labels: [],
      headRefName: 'feat/12-search-box',
      headRefOid: SHA,
      requiredCheckNames: REQUIRED,
      checks: PASSING,
      closingIssues: [{ number: 12, labels: ['type:story', 'agent-ready'] }],
    });
    expect(gh.calls).toEqual([
      [
        'pr',
        'view',
        'feat/12-x',
        '--repo',
        'o/r',
        '--json',
        'number,isDraft,labels,headRefName,headRefOid,baseRefName,closingIssuesReferences',
      ],
      ['api', 'repos/o/r/rules/branches/main'],
      ['pr', 'checks', '42', '--repo', 'o/r', '--json', 'name,bucket'],
      ['issue', 'view', 'https://github.com/o/r/issues/12', '--json', 'labels'],
    ]);
  });

  it('looks up the current branch PR when the command names none', () => {
    const gh = fakeGh(normalPr);
    lookUpPullRequest(parseMergeCommand(['gh', 'pr', 'merge', '--squash'])!, gh.run);
    expect(gh.calls[0]?.slice(0, 3)).toEqual(['pr', 'view', '--json']);
    // gh api fills in {owner}/{repo} from the current repo.
    expect(gh.calls[1]).toEqual(['api', 'repos/{owner}/{repo}/rules/branches/main']);
  });
});

describe('requiredChecksFromRules', () => {
  it('collects the check names from every required_status_checks rule', () => {
    const rules = [
      { type: 'pull_request', parameters: {} },
      {
        type: 'required_status_checks',
        parameters: { required_status_checks: [{ context: 'a' }] },
      },
      {
        type: 'required_status_checks',
        parameters: { required_status_checks: [{ context: 'b' }, { context: 'a' }] },
      },
    ];
    expect(requiredChecksFromRules(rules)).toEqual(['a', 'b']);
  });

  it('returns none when no rule requires checks', () => {
    expect(requiredChecksFromRules([{ type: 'deletion' }])).toEqual([]);
  });

  it('throws on output that is not a list of rules', () => {
    expect(() => requiredChecksFromRules({ message: 'Not Found' })).toThrow('unexpected rules');
  });
});

describe('parseMergeCommand reads the expected head commit', () => {
  const parse = (command: string) =>
    parseMergeCommand(simpleCommands(command)[0] ?? [])?.headCommit;

  it.each([
    ['--match-head-commit value', 'gh pr merge 42 -s --match-head-commit abc', 'abc'],
    ['--match-head-commit=value', 'gh pr merge 42 -s --match-head-commit=abc', 'abc'],
    ['gh api -f sha=', 'gh api -X PUT repos/o/r/pulls/42/merge -f sha=abc', 'abc'],
    ['gh api -F sha=', 'gh api -X PUT repos/o/r/pulls/42/merge -F sha=abc', 'abc'],
    ['none given', 'gh pr merge 42 -s', null],
  ])('%s', (_name, command, commit) => {
    expect(parse(command)).toBe(commit);
  });

  it('does not read the commit as the PR', () => {
    expect(
      parseMergeCommand(simpleCommands('gh pr merge --match-head-commit abc -s')[0]!)?.pr,
    ).toBeNull();
  });
});

describe('withTimeBudget', () => {
  it('gives each call the per-call limit, or what is left of the budget if less', () => {
    let clock = 0;
    const limits: number[] = [];
    const run = withTimeBudget(
      (_args, timeoutMs) => {
        limits.push(timeoutMs);
        clock += 7000;
        return '{}';
      },
      20000,
      8000,
      () => clock,
    );
    run(['a']);
    run(['b']);
    run(['c']);
    expect(limits).toEqual([8000, 8000, 6000]);
    expect(() => run(['d'])).toThrow('gh lookups took longer than 20 seconds');
    expect(limits).toHaveLength(3);
  });

  it('blocks a merge whose lookups run out of time', () => {
    let clock = 0;
    const slow = withTimeBudget(
      (args) => {
        clock += 20000;
        return fakeGh(normalPr).run(args);
      },
      20000,
      8000,
      () => clock,
    );
    const decision = evaluate(PR_MERGE, { ...defaultConfig(), agentMergesPrs: true }, RULES, slow);
    expect(decision.action === 'block' && decision.reason).toContain('took longer than 20 seconds');
  });
});
