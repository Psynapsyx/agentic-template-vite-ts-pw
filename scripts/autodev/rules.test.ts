import { describe, expect, it } from 'vitest';
import { defaultConfig } from './config.ts';
import { blockReason, evaluate, ghArgs, RULES, type Rule } from './rules.ts';

const config = defaultConfig();

function decide(command: string) {
  return evaluate(command, config).action;
}

describe('the agent-ready trust gate', () => {
  describe('blocks', () => {
    it.each([
      ['gh issue edit --add-label', 'gh issue edit 12 --add-label agent-ready'],
      ['--add-label=value', 'gh issue edit 12 --add-label=agent-ready'],
      ['a quoted label', `gh issue edit 12 --add-label "agent-ready"`],
      ['a comma-separated list', 'gh issue edit 12 --add-label bug,agent-ready'],
      ['a list with spaces', `gh issue edit 12 --add-label 'bug, agent-ready'`],
      ['any letter case', 'gh issue edit 12 --add-label Agent-Ready'],
      ['other flags first', 'gh issue edit 12 --repo o/r --title x --add-label agent-ready'],
      ['gh issue create --label', 'gh issue create --title x --body y --label agent-ready'],
      ['gh issue create -l', 'gh issue create -t x -b y -l agent-ready'],
      ['-lvalue', 'gh issue create -t x -lagent-ready'],
      ['--label=value', 'gh issue create -t x --label=type:task,agent-ready'],
      ['gh label edit --name', 'gh label edit bug --name agent-ready'],
      ['gh label edit -n', 'gh label edit bug -n agent-ready'],
    ])('%s', (_, command) => {
      expect(decide(command)).toBe('block');
    });

    it.each([
      ['gh api -f labels[]=', 'gh api repos/o/r/issues/12/labels -f "labels[]=agent-ready"'],
      [
        'gh api -X POST --raw-field',
        'gh api -X POST repos/o/r/issues/12/labels --raw-field labels[]=agent-ready',
      ],
      [
        'gh api --method PUT',
        'gh api --method PUT repos/o/r/issues/12/labels -f labels[]=agent-ready',
      ],
      ['gh api -X PATCH issue', `gh api -X PATCH repos/o/r/issues/12 -F 'labels[]=agent-ready'`],
      ['gh api renaming a label', 'gh api -X PATCH repos/o/r/labels/bug -f new_name=agent-ready'],
      ['gh api creating an issue', 'gh api repos/o/r/issues -f title=x -f "labels[]=agent-ready"'],
      [
        'GraphQL addLabelsToLabelable',
        `gh api graphql -f query='mutation { addLabelsToLabelable(input: {labelableId: "I_1", labelIds: ["LA_1"]}) { clientMutationId } }'`,
      ],
      [
        'GraphQL createIssue with labelIds',
        `gh api graphql -f query='mutation($l: [ID!]) { createIssue(input: {repositoryId: "R_1", title: "x", labelIds: $l}) { issue { id } } }'`,
      ],
    ])('%s', (_, command) => {
      expect(decide(command)).toBe('block');
    });

    it.each([
      ['after &&', 'gh issue view 12 && gh issue edit 12 --add-label agent-ready'],
      ['after ;', 'echo hi; gh issue edit 12 --add-label agent-ready'],
      ['in a pipeline', 'echo 12 | xargs gh issue edit --add-label agent-ready'],
      ['inside $( )', 'echo $(gh issue edit 12 --add-label agent-ready)'],
      ['in bash -c', `bash -c 'gh issue edit 12 --add-label agent-ready'`],
      ['in pwsh -Command', `pwsh -Command "gh issue edit 12 --add-label agent-ready"`],
      [
        'with a path to gh',
        '"C:/Program Files/GitHub CLI/gh.exe" issue edit 12 --add-label agent-ready',
      ],
      ['after env variables', 'GH_REPO=o/r gh issue edit 12 --add-label agent-ready'],
      // gh is found anywhere in a command, so that wrappers like xargs, env and
      // sudo can't hide it. Erring on the side of blocking is deliberate.
      ['even when gh is only an argument', 'echo gh issue edit 12 --add-label agent-ready'],
    ])('%s', (_, command) => {
      expect(decide(command)).toBe('block');
    });
  });

  describe('allows', () => {
    it.each([
      ['adding other labels', 'gh issue edit 12 --add-label bug,needs-human'],
      ['a label that only contains the name', 'gh issue edit 12 --add-label not-agent-ready'],
      ['creating an issue with other labels', 'gh issue create -t x -b y --label type:task'],
      ['removing agent-ready', 'gh issue edit 12 --remove-label agent-ready'],
      ['listing issues with agent-ready', 'gh issue list --label agent-ready'],
      ['viewing an issue', 'gh issue view 12 --json labels'],
      ['mentioning it in a comment', 'gh issue comment 12 --body "Please add agent-ready"'],
      ['mentioning it in an issue body', `gh issue create -t x -b 'needs the agent-ready label'`],
      ['creating the label itself', 'gh label create agent-ready --color 0E8A16'],
      ['renaming agent-ready away', 'gh label edit agent-ready --name approved'],
      ['gh api reads', 'gh api "repos/o/r/issues?labels=agent-ready"'],
      ['gh api -X GET searches', `gh api -X GET search/issues -f q='label:agent-ready'`],
      ['gh api removing it', 'gh api -X DELETE repos/o/r/issues/12/labels/agent-ready'],
      ['gh api adding other labels', 'gh api repos/o/r/issues/12/labels -f "labels[]=bug"'],
      [
        'GraphQL queries',
        `gh api graphql -f query='query { repository(owner: "o", name: "r") { labels(first: 10) { nodes { name } } } }'`,
      ],
      ['git commit messages', `git commit -m "docs: explain --add-label agent-ready"`],
    ])('%s', (_, command) => {
      expect(decide(command)).toBe('allow');
    });
  });

  it('names the rule and says it is always on', () => {
    const decision = evaluate('gh issue edit 1 --add-label agent-ready', config);
    expect(decision).toEqual({
      action: 'block',
      ruleId: 'agent-ready-label',
      reason:
        'Blocked by the "agent-ready-label" rule. Only the owner adds the "agent-ready" label: ' +
        'it is their approval for an agent to work an issue. Ask the owner to add it. ' +
        'This rule is always on: it is not an autodev option. See docs/AUTODEV.md.',
    });
  });

  it('is not tied to any option', () => {
    expect(RULES.find((rule) => rule.id === 'agent-ready-label')?.option).toBeUndefined();
  });
});

describe('evaluate with option rules', () => {
  // A made-up option and rule, to test how evaluate treats option rules.
  const closeRule: Rule = {
    id: 'close',
    option: 'agentClosesPrs',
    why: 'The owner closes PRs.',
    matches: (words) => ghArgs(words)?.slice(0, 2).join(' ') === 'pr close',
  };

  it('blocks while the option is false, naming it and how to change it', () => {
    expect(evaluate('gh pr close 3', { agentClosesPrs: false }, [closeRule])).toEqual({
      action: 'block',
      ruleId: 'close',
      decidedBy: ['agentClosesPrs'],
      reason:
        'Blocked by the autodev option "agentClosesPrs", which is false. The owner closes PRs. ' +
        'To allow this, the owner can set "agentClosesPrs": true in autodev.json. See docs/AUTODEV.md.',
    });
  });

  it('allows once the option is true, saying the option decided it', () => {
    expect(evaluate('gh pr close 3', { agentClosesPrs: true }, [closeRule])).toEqual({
      action: 'allow',
      decidedBy: ['agentClosesPrs'],
    });
  });

  it('does not name an option for a command no rule matches', () => {
    expect(evaluate('gh pr view 3', { agentClosesPrs: true }, [closeRule])).toEqual({
      action: 'allow',
    });
  });

  it('does not name an option for the always-on rules', () => {
    const decision = evaluate('gh issue edit 1 --add-label agent-ready', {});
    expect(decision).not.toHaveProperty('decidedBy');
  });

  it('blocks when the config does not have the option at all', () => {
    expect(evaluate('gh pr close 3', {}, [closeRule]).action).toBe('block');
  });

  it('allows commands no rule matches', () => {
    expect(evaluate('npm test', { agentClosesPrs: false }, [closeRule])).toEqual({
      action: 'allow',
    });
  });
});

describe('blockReason', () => {
  it('describes an always-on rule', () => {
    expect(blockReason({ id: 'x', why: 'Because.', matches: () => true })).toBe(
      'Blocked by the "x" rule. Because. This rule is always on: it is not an autodev option. See docs/AUTODEV.md.',
    );
  });
});
