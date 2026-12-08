import { describe, expect, it } from 'vitest';
import { programName, simpleCommands } from './shellCommand.ts';

describe('simpleCommands', () => {
  it('splits a command into words', () => {
    expect(simpleCommands('gh issue view 95')).toEqual([['gh', 'issue', 'view', '95']]);
  });

  it('removes single and double quotes', () => {
    expect(simpleCommands(`gh issue edit 1 --add-label 'a b' --body "x y"`)).toEqual([
      ['gh', 'issue', 'edit', '1', '--add-label', 'a b', '--body', 'x y'],
    ]);
  });

  it('keeps an empty quoted word', () => {
    expect(simpleCommands(`echo ''`)).toEqual([['echo', '']]);
  });

  it('handles backslash escapes outside and inside double quotes', () => {
    expect(simpleCommands(String.raw`echo a\ b "c\"d"`)).toEqual([['echo', 'a b', 'c"d']]);
  });

  it('splits on ; && || | & and newlines', () => {
    expect(simpleCommands('a 1; b 2 && c 3 || d 4 | e 5 & f 6\ng 7')).toEqual([
      ['a', '1'],
      ['b', '2'],
      ['c', '3'],
      ['d', '4'],
      ['e', '5'],
      ['f', '6'],
      ['g', '7'],
    ]);
  });

  it('does not split on operators inside quotes', () => {
    expect(simpleCommands(`echo "a; b && c"`)).toEqual([['echo', 'a; b && c']]);
  });

  it('finds commands inside $( ), backticks and subshells', () => {
    expect(simpleCommands('x=$(gh a) ; echo `gh b` ; (gh c)')).toEqual([
      ['x='],
      ['gh', 'a'],
      ['echo'],
      ['gh', 'b'],
      ['gh', 'c'],
    ]);
  });

  it('finds commands inside a substitution in double quotes', () => {
    expect(simpleCommands('echo "id: $(gh issue create --label x)"')).toEqual([
      ['echo', 'id: $(gh issue create --label x)'],
      ['gh', 'issue', 'create', '--label', 'x'],
    ]);
  });

  it('finds commands in a bash -c string', () => {
    expect(simpleCommands(`bash -c 'gh issue edit 1 --add-label x'`)).toEqual([
      ['bash', '-c', 'gh issue edit 1 --add-label x'],
      ['gh', 'issue', 'edit', '1', '--add-label', 'x'],
    ]);
  });

  it('finds commands in a pwsh -Command string and in eval', () => {
    expect(simpleCommands(`pwsh -NoProfile -Command "gh a"; eval 'gh b'`)).toEqual([
      ['pwsh', '-NoProfile', '-Command', 'gh a'],
      ['eval', 'gh b'],
      ['gh', 'a'],
      ['gh', 'b'],
    ]);
  });

  it('returns nothing for an empty command', () => {
    expect(simpleCommands('  ;  ')).toEqual([]);
  });

  it('does not loop on unterminated quotes', () => {
    expect(simpleCommands(`echo 'abc`)).toEqual([['echo', 'abc']]);
    expect(simpleCommands(`echo "abc`)).toEqual([['echo', 'abc']]);
  });
});

describe('programName', () => {
  it.each([
    ['gh', 'gh'],
    ['/usr/bin/gh', 'gh'],
    ['C:\\Program Files\\GitHub CLI\\gh.exe', 'gh'],
    ['GH.EXE', 'gh'],
  ])('reads %s as %s', (word, name) => {
    expect(programName(word)).toBe(name);
  });
});
