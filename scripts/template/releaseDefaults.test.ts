// Checks the template's release automation for #140: the workflow that resets
// autodev.json on the Release PR and restores it afterwards, and the CI step
// that fails the Release PR if the reset is missing. Template-only: a project
// made from the template deletes this folder, the workflow and the CI step.
//
// Workflows are read as text with Vite's ?raw suffix: the project has no YAML
// parser.
import { describe, expect, it } from 'vitest';
import readme from '../../README.md?raw';
import setupProject from '../../docs/examples/setup-project.md?raw';
import ci from '../../.github/workflows/ci.yml?raw';
import release from '../../.github/workflows/release-autodev-defaults.yml?raw';

const TEMPLATE_ONLY = "github.repository == 'Psynapsyx/agentic-template-vite-ts-pw'";
const RELEASE_BRANCH = "startsWith(github.event.pull_request.head.ref, 'release-please--')";

// The lines of one job, from its id under `jobs:` to the next job's id.
function job(workflow: string, id: string): string {
  const lines = workflow.split(/\r?\n/);
  const start = lines.indexOf(`  ${id}:`);
  if (start === -1) return '';
  const end = lines.findIndex((line, i) => i > start && /^ {2}[a-z][\w-]*:$/.test(line));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

describe('release-autodev-defaults.yml', () => {
  it.each(['reset', 'restore'])(
    'runs the %s job only for the Release PR branch, in the template repo',
    (id) => {
      const text = job(release, id);
      expect(text).toContain(TEMPLATE_ONLY);
      expect(text).toContain(RELEASE_BRANCH);
      expect(text).toContain('head.repo.full_name == github.repository');
    },
  );

  it('resets with the script, then pushes to the Release PR branch with the App token', () => {
    const text = job(release, 'reset');
    expect(text).toContain('node scripts/autodev/reset-defaults.ts');
    expect(text).toContain('create-github-app-token');
    expect(text).toContain('git push origin "HEAD:${HEAD_REF}"');
  });

  it('restores only after the Release PR is merged, from the commit before it', () => {
    const text = job(release, 'restore');
    expect(text).toContain("github.event.action == 'closed'");
    expect(text).toContain('github.event.pull_request.merged == true');
    expect(text).toContain('git show "HEAD^:autodev.json"');
    expect(text).toContain('gh pr create');
  });

  it('never gives GITHUB_TOKEN any permissions', () => {
    expect(release).toMatch(/^permissions: \{\}$/m);
  });
});

describe('ci.yml', () => {
  const step = ci.slice(ci.indexOf('- name: Autodev options at defaults'));
  const stepText = step.slice(0, step.indexOf('- name: Dependency audit'));

  it('checks the defaults on the Release PR only, in the template repo', () => {
    expect(stepText).toContain('npm run autodev:check');
    expect(stepText).toContain("startsWith(github.head_ref, 'release-please--')");
    expect(stepText).toContain(TEMPLATE_ONLY);
  });
});

describe('the setup steps', () => {
  it('start with resetting autodev.json, in the README and in the setup issue', () => {
    expect(readme).toMatch(
      /^3\. \*\*Reset `autodev.json` to the defaults\.\*\* Run `npm run autodev:defaults`/m,
    );
    expect(setupProject.indexOf('npm run autodev:defaults')).toBeLessThan(
      setupProject.indexOf('placeholder'),
    );
  });

  it('end with deleting the template-only release workflow', () => {
    expect(readme).toContain('.github/workflows/release-autodev-defaults.yml');
    expect(setupProject).toContain('.github/workflows/release-autodev-defaults.yml');
  });
});
