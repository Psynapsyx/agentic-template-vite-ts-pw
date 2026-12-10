import { describe, expect, it } from 'vitest';
import type { LoadedConfig } from './config.ts';
import { hookOutput } from './hookOutput.ts';
import type { Decision } from './rules.ts';

const BLOCK: Decision = {
  action: 'block',
  ruleId: 'agentMergesPrs',
  reason: 'Blocked. See docs/AUTODEV.md.',
};
const ALLOW: Decision = { action: 'allow' };

function loaded(warnings: string[] = []): LoadedConfig {
  return { config: { agentMergesPrs: false }, warnings };
}

describe('hookOutput', () => {
  it('says nothing when a command is allowed and the config is fine', () => {
    expect(hookOutput(ALLOW, loaded())).toEqual({});
  });

  it('denies a blocked command with the decision reason', () => {
    expect(hookOutput(BLOCK, loaded())).toEqual({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: 'Blocked. See docs/AUTODEV.md.',
      },
    });
  });

  it('shows config warnings to the user', () => {
    expect(hookOutput(ALLOW, loaded(['Bad file.', 'Worse file.'])).systemMessage).toBe(
      'autodev hook: Bad file.\nautodev hook: Worse file.',
    );
  });

  it('shows warnings alongside a deny decision', () => {
    const output = hookOutput(BLOCK, loaded(['Bad file.']));
    expect(output.systemMessage).toBe('autodev hook: Bad file.');
    expect(output.hookSpecificOutput?.permissionDecision).toBe('deny');
  });
});
