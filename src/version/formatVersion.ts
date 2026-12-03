/**
 * Formats the app version for display, with the short commit SHA of the build
 * when there is one: "0.1.0" and "a1b2c3d" become "v0.1.0 (a1b2c3d)".
 * Without a SHA, "0.1.0" becomes "v0.1.0".
 */
export function formatVersion(version: string, commit?: string | null): string {
  return commit ? `v${version} (${commit})` : `v${version}`;
}
