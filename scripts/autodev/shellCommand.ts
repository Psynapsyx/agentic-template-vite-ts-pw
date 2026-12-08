// Splits a shell command line into the simple commands it runs, as lists of
// words, so the hook's rules can look at each command's arguments.
//
// This is a best-effort reader of Bash and PowerShell syntax, not a full
// parser. It handles what matters for spotting a command:
// - single and double quotes, and backslash escapes
// - the operators that start a new command: ; & | && || newlines ( ) and `
// - command substitution, $( ... ) and backticks, including inside double
//   quotes
// - a command string passed to a shell: bash -c '...', pwsh -Command '...'
//   and eval '...'
//
// It doesn't expand variables, aliases or globs, so a command built at run
// time can get past it. docs/AUTODEV.md lists the hook's limits.
//
// This module must stay free of Node APIs and dependencies.

/** Separators that end one command and start the next. */
const COMMAND_BREAKS = new Set([';', '&', '|', '\n', '\r', '(', ')', '`']);

/** Shells whose -c argument is itself a command line. */
const POSIX_SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh']);
const POWERSHELLS = new Set(['pwsh', 'powershell']);

/** Stops runaway recursion on deeply nested command strings. */
const MAX_DEPTH = 5;

/**
 * Returns every simple command in a command line, each as a list of words
 * with quotes removed. Commands inside substitutions and shell -c strings
 * are included as well, after the command that contains them.
 */
export function simpleCommands(commandLine: string, depth = 0): string[][] {
  if (depth > MAX_DEPTH) return [];
  const { commands, nested } = tokenize(commandLine);
  const inner: string[] = [...nested];
  for (const words of commands) inner.push(...commandStrings(words));
  return [...commands, ...inner.flatMap((line) => simpleCommands(line, depth + 1))];
}

/** Returns the program's name without its folder or .exe, in lower case. */
export function programName(word: string): string {
  const base = word.split(/[\\/]/).pop() ?? '';
  return base.toLowerCase().replace(/\.exe$/, '');
}

/** Command strings a command passes on to a shell or to eval. */
function commandStrings(words: string[]): string[] {
  const [first, ...args] = words;
  if (first === undefined) return [];
  const program = programName(first);

  if (program === 'eval') return [args.join(' ')];
  if (POSIX_SHELLS.has(program)) {
    const index = args.indexOf('-c');
    const script = index === -1 ? undefined : args[index + 1];
    return script === undefined ? [] : [script];
  }
  if (POWERSHELLS.has(program)) {
    const index = args.findIndex((arg) => /^-(c|command)$/i.test(arg));
    return index === -1 ? [] : [args.slice(index + 1).join(' ')];
  }
  return [];
}

interface Tokens {
  /** The top-level commands, as words. */
  commands: string[][];
  /** The text of substitutions found inside double quotes, to parse again. */
  nested: string[];
}

function tokenize(line: string): Tokens {
  const commands: string[][] = [];
  const nested: string[] = [];
  let words: string[] = [];
  let word = '';
  let inWord = false;

  const endWord = () => {
    if (inWord) words.push(word);
    word = '';
    inWord = false;
  };
  const endCommand = () => {
    endWord();
    if (words.length > 0) commands.push(words);
    words = [];
  };

  for (let i = 0; i < line.length; i++) {
    const char = line[i] ?? '';

    if (char === ' ' || char === '\t') {
      endWord();
    } else if (char === '$' && line[i + 1] === '(') {
      endCommand();
      i++;
    } else if (COMMAND_BREAKS.has(char)) {
      endCommand();
    } else if (char === '\\') {
      i++;
      word += line[i] ?? '';
      inWord = true;
    } else if (char === "'") {
      const end = line.indexOf("'", i + 1);
      const stop = end === -1 ? line.length : end;
      word += line.slice(i + 1, stop);
      inWord = true;
      i = stop;
    } else if (char === '"') {
      inWord = true;
      i++;
      for (; i < line.length && line[i] !== '"'; i++) {
        const inner = line[i] ?? '';
        if (inner === '\\' && i + 1 < line.length) {
          i++;
          word += line[i] ?? '';
        } else if (inner === '$' && line[i + 1] === '(') {
          const end = matchingParen(line, i + 1);
          nested.push(line.slice(i + 2, end));
          word += line.slice(i, end + 1);
          i = end;
        } else if (inner === '`') {
          const end = line.indexOf('`', i + 1);
          const stop = end === -1 ? line.length : end;
          nested.push(line.slice(i + 1, stop));
          word += line.slice(i, stop + 1);
          i = stop;
        } else {
          word += inner;
        }
      }
    } else {
      word += char;
      inWord = true;
    }
  }
  endCommand();
  return { commands, nested };
}

/** Returns the index of the ")" that closes the "(" at `open`, or the end. */
function matchingParen(line: string, open: number): number {
  let depth = 0;
  for (let i = open; i < line.length; i++) {
    if (line[i] === '(') depth++;
    if (line[i] === ')' && --depth === 0) return i;
  }
  return line.length;
}
