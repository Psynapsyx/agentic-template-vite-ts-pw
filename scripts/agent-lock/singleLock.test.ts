import { describe, expect, it } from 'vitest';
import { findOutrankingClaim, formatYieldComment, outranks, type LockClaim } from './singleLock.ts';

const claim = (issue: number, claimedAt: string): LockClaim => ({ issue, claimedAt });

// The three real claims from 2026-12-09, when four threads started at once.
const C36 = claim(36, '2026-12-09T22:38:40Z');
const C34 = claim(34, '2026-12-09T22:38:57Z');
const C23 = claim(23, '2026-12-09T22:38:58Z');

describe('outranks', () => {
  it('ranks the earlier claim first', () => {
    expect(outranks(C36, C34)).toBe(true);
    expect(outranks(C34, C36)).toBe(false);
  });

  it('ranks the lower issue number first when claimed at the same time', () => {
    const a = claim(5, '2026-12-09T22:00:00Z');
    const b = claim(9, '2026-12-09T22:00:00Z');
    expect(outranks(a, b)).toBe(true);
    expect(outranks(b, a)).toBe(false);
  });

  it('compares times, not strings, so time zone spellings agree', () => {
    expect(outranks(claim(2, '2026-12-09T23:00:00+01:00'), claim(1, '2026-12-09T22:30:00Z'))).toBe(
      true,
    );
  });
});

describe('findOutrankingClaim', () => {
  it('keeps the lock when nothing else is locked', () => {
    expect(findOutrankingClaim(C36, [])).toBeUndefined();
  });

  it('ignores a claim for the same issue', () => {
    expect(findOutrankingClaim(C36, [C36])).toBeUndefined();
  });

  it('keeps the lock of the earliest claim among simultaneous ones', () => {
    expect(findOutrankingClaim(C36, [C34, C23])).toBeUndefined();
  });

  it('removes every later claim, naming the earliest holder', () => {
    expect(findOutrankingClaim(C34, [C36, C23])).toEqual(C36);
    expect(findOutrankingClaim(C23, [C36, C34])).toEqual(C36);
  });

  it('gives the same single holder whichever run decides', () => {
    const all = [C23, C36, C34];
    const keepers = all.filter(
      (own) =>
        findOutrankingClaim(
          own,
          all.filter((c) => c !== own),
        ) === undefined,
    );
    expect(keepers).toEqual([C36]);
  });

  it('lets a new claim lose to a lock that is already held', () => {
    const newcomer = claim(135, '2026-12-10T08:00:00Z');
    expect(findOutrankingClaim(newcomer, [C36])).toEqual(C36);
    expect(findOutrankingClaim(C36, [newcomer])).toBeUndefined();
  });
});

describe('formatYieldComment', () => {
  it('names the removed label, the issue it was removed from and the holder', () => {
    const text = formatYieldComment(34, C36, 'agent-working');
    expect(text).toContain('`agent-working` label from #34');
    expect(text).toContain('#36 already has the lock');
    expect(text).toContain('`parallelAgents`');
  });
});
