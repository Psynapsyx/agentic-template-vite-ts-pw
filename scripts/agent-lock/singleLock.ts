// Decides who keeps the agent-working lock when parallelAgents is false and
// several issues were locked at once. /work-issue checks for other locks and
// then adds its own, so agents that start together can all pass the check
// (#135). .github/workflows/agent-lock.yml calls this module when a lock is
// added, and the issue that doesn't rank first removes its own lock.
//
// Every run ranks the same claims the same way, so simultaneous claims always
// resolve to one holder. A lock that has been held longer always outranks a
// newer one, so a new claim never takes an existing lock away.
//
// This module must stay free of Node APIs and dependencies: the workflow
// imports it directly with Node's built-in TypeScript type stripping.

/** An issue's lock, and when the label was last added to it. */
export interface LockClaim {
  issue: number;
  /** ISO 8601 time of the issue's latest `labeled` event for the lock. */
  claimedAt: string;
}

/** True if `a` ranks before `b`: claimed earlier, or at the same time with the lower issue number. */
export function outranks(a: LockClaim, b: LockClaim): boolean {
  const byTime = Date.parse(a.claimedAt) - Date.parse(b.claimedAt);
  return byTime !== 0 ? byTime < 0 : a.issue < b.issue;
}

/**
 * Returns the claim that ranks first among those that outrank `own`, or
 * undefined if `own` ranks first and keeps its lock. Claims for `own`'s own
 * issue are ignored.
 */
export function findOutrankingClaim(
  own: LockClaim,
  others: readonly LockClaim[],
): LockClaim | undefined {
  let first: LockClaim | undefined;
  for (const claim of others) {
    if (claim.issue === own.issue || !outranks(claim, own)) continue;
    if (first === undefined || outranks(claim, first)) first = claim;
  }
  return first;
}

/** The comment left on an issue whose lock was removed because another issue holds one. */
export function formatYieldComment(issue: number, holder: LockClaim, lock: string): string {
  return [
    `Removed the \`${lock}\` label from #${issue}: \`parallelAgents\` is \`false\` in \`autodev.json\`, so only one agent works at a time, and #${holder.issue} already has the lock.`,
    '',
    `The lock on #${holder.issue} stays until its PR is merged or closed. After that, an agent can take #${issue} again. To work both at once, the owner can set \`parallelAgents\` to \`true\`.`,
  ].join('\n');
}
