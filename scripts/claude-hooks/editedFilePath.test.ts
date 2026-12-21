import { describe, expect, it } from 'vitest';
import { editedFilePath } from './editedFilePath.ts';

describe('editedFilePath', () => {
  it('reads the path from an Edit event', () => {
    const event = { tool_name: 'Edit', tool_input: { file_path: '/repo/src/main.ts' } };
    expect(editedFilePath(JSON.stringify(event))).toBe('/repo/src/main.ts');
  });

  it('keeps a Windows path as it is', () => {
    const event = { tool_input: { file_path: 'C:\\repo\\src\\main.ts' } };
    expect(editedFilePath(JSON.stringify(event))).toBe('C:\\repo\\src\\main.ts');
  });

  it.each([
    ['text that is not JSON', 'not json'],
    ['empty input', ''],
    ['JSON that is not an object', '42'],
    ['null', 'null'],
    ['an event with no tool_input', '{"tool_name":"Edit"}'],
    ['a tool_input that is not an object', '{"tool_input":"x"}'],
    ['an event with no file_path', '{"tool_input":{"command":"ls"}}'],
    ['a file_path that is not a string', '{"tool_input":{"file_path":7}}'],
    ['a blank file_path', '{"tool_input":{"file_path":"  "}}'],
  ])('returns null for %s', (_name, input) => {
    expect(editedFilePath(input)).toBeNull();
  });
});
