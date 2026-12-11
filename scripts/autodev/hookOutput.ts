// Builds the JSON the hook prints for Claude Code, from its decision and the
// config it loaded. Kept apart from hook.ts so it can be type-checked and
// unit-tested.
//
// This module must stay free of Node APIs and dependencies.

import type { LoadedConfig } from './config.ts';
import type { Decision } from './rules.ts';

/** The fields of a PreToolUse hook's output that the hook uses. */
export interface HookOutput {
  /** Shown to the user. */
  systemMessage?: string;
  /** A deny decision, whose reason the agent sees. */
  hookSpecificOutput?: {
    hookEventName: 'PreToolUse';
    permissionDecision: 'deny';
    permissionDecisionReason: string;
  };
}

/**
 * The hook's output. Empty means "nothing to say": the command goes through
 * Claude Code's usual permission checks. Config warnings are shown to the user.
 */
export function hookOutput(decision: Decision, loaded: LoadedConfig): HookOutput {
  const output: HookOutput = {};
  if (decision.action === 'block') {
    output.hookSpecificOutput = {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: decision.reason,
    };
  }
  if (loaded.warnings.length > 0) {
    output.systemMessage = loaded.warnings.map((warning) => `autodev hook: ${warning}`).join('\n');
  }
  return output;
}
