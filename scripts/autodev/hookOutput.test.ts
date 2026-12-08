import { describe, expect, it } from 'vitest';
import type { LoadedConfig } from './config.ts';
import { hookOutput } from './hookOutput.ts';
import type { Decision } from './rules.ts';

const BLOCK: Decision = {
  action: 'block',
  ruleId: 'agentMergesPrs',
  reason: 'Blocked. See docs/AUTODEV.md.',
  decidedBy: ['agentMergesPrs'],
};
const ALLOW: Decision = { action: 'allow', decidedBy: ['agentMergesPrs'] };

function loaded(localKeys: string[], warnings: string[] = []): LoadedConfig {
  return {
    config: { agentMergesPrs: localKeys.length > 0, agentMergesReleasePr: true },
    localKeys,
    warnings,
  };
}

describe('hookOutput', () => {
  it('says nothing when a command is allowed by the committed settings', () => {
    expect(hookOutput(ALLOW, loaded([]))).toEqual({});
    expect(hookOutput({ action: 'allow' }, loaded(['agentMergesPrs']))).toEqual({});
  });

  it('denies a blocked command with the decision reason', () => {
    expect(hookOutput(BLOCK, loaded([]))).toEqual({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: 'Blocked. See docs/AUTODEV.md.',
      },
    });
  });

  it('says when a value from autodev.local.json allowed the command', () => {
    expect(hookOutput(ALLOW, loaded(['agentMergesPrs']))).toEqual({
      systemMessage:
        'autodev hook: allowed because "agentMergesPrs": true is set in autodev.local.json, ' +
        'a local override of autodev.json.',
    });
  });

  it('says when a value from autodev.local.json blocked the command', () => {
    const output = hookOutput(BLOCK, {
      ...loaded(['agentMergesPrs']),
      config: { agentMergesPrs: false },
    });
    expect(output.hookSpecificOutput?.permissionDecisionReason).toBe(
      'Blocked. See docs/AUTODEV.md. "agentMergesPrs": false is set in autodev.local.json, ' +
        "the owner's local override, not in autodev.json.",
    );
  });

  it('names every local value that decided the command', () => {
    const decision: Decision = {
      action: 'allow',
      decidedBy: ['agentMergesPrs', 'agentMergesReleasePr'],
    };
    expect(
      hookOutput(decision, loaded(['agentMergesPrs', 'agentMergesReleasePr'])).systemMessage,
    ).toContain('"agentMergesPrs": true and "agentMergesReleasePr": true are set');
  });

  it('only names the deciding values that came from the local file', () => {
    const decision: Decision = {
      action: 'allow',
      decidedBy: ['agentMergesPrs', 'agentMergesReleasePr'],
    };
    expect(hookOutput(decision, loaded(['agentMergesPrs'])).systemMessage).toContain(
      'because "agentMergesPrs": true is set in',
    );
  });

  it('shows config warnings to the user, alongside any other message', () => {
    expect(hookOutput(ALLOW, loaded(['agentMergesPrs'], ['Bad file.'])).systemMessage).toBe(
      'autodev hook: Bad file.\nautodev hook: allowed because "agentMergesPrs": true is set in ' +
        'autodev.local.json, a local override of autodev.json.',
    );
  });
});
