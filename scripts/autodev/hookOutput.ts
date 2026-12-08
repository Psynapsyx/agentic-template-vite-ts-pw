// Builds the JSON the hook prints for Claude Code, from its decision and the
// config it loaded. Kept apart from hook.ts so it can be type-checked and
// unit-tested.
//
// This module must stay free of Node APIs and dependencies.

import { LOCAL_CONFIG_FILE, type LoadedConfig } from './config.ts';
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
 * Claude Code's usual permission checks. When an option set in
 * autodev.local.json decided the command, the output says so, whether the
 * command was blocked or allowed.
 */
export function hookOutput(decision: Decision, loaded: LoadedConfig): HookOutput {
  const messages = loaded.warnings.map((warning) => `autodev hook: ${warning}`);
  const local = (decision.decidedBy ?? []).filter((key) => loaded.localKeys.includes(key));
  const fromLocal = local.length === 0 ? null : localSettings(local, loaded);

  const output: HookOutput = {};
  if (decision.action === 'block') {
    const note =
      fromLocal === null
        ? ''
        : ` ${fromLocal} in ${LOCAL_CONFIG_FILE}, the owner's local override, not in autodev.json.`;
    output.hookSpecificOutput = {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: decision.reason + note,
    };
  } else if (fromLocal !== null) {
    messages.push(
      `autodev hook: allowed because ${fromLocal} in ${LOCAL_CONFIG_FILE}, a local override of autodev.json.`,
    );
  }
  if (messages.length > 0) output.systemMessage = messages.join('\n');
  return output;
}

/** For example: `"agentMergesPrs": true is set`. */
function localSettings(keys: readonly string[], loaded: LoadedConfig): string {
  const list = keys.map((key) => `"${key}": ${String(loaded.config[key])}`).join(' and ');
  return `${list} ${keys.length === 1 ? 'is' : 'are'} set`;
}
