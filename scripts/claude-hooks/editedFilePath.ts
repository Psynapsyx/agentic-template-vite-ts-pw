// Reads the edited file's path from a Claude Code PostToolUse hook event.
// Used by .claude/hooks/format-edited-file.mjs. Kept apart from it so it can
// be unit tested; the entry point only does the I/O.

/**
 * Returns `tool_input.file_path` from the hook event's JSON text, or null if
 * the text isn't JSON or holds no usable path. It never throws: a hook that
 * can't read its input must not get in the way of the edit.
 */
export function editedFilePath(eventJson: string): string | null {
  let event: unknown;
  try {
    event = JSON.parse(eventJson);
  } catch {
    return null;
  }
  if (typeof event !== 'object' || event === null) return null;
  const toolInput = (event as { tool_input?: unknown }).tool_input;
  if (typeof toolInput !== 'object' || toolInput === null) return null;
  const filePath = (toolInput as { file_path?: unknown }).file_path;
  return typeof filePath === 'string' && filePath.trim() !== '' ? filePath : null;
}
