// Checks the template's autodev reset for #140 and #150: the CI step that fails
// the Release PR if autodev.json isn't at its defaults, and the setup step that
// resets it. Template-only: a project made from the template deletes this
// folder. Workflows are read as text with Vite's ?raw suffix.
import { describe, expect, it } from 'vitest';
import readme from '../../README.md?raw';
import setupProject from '../../docs/examples/setup-project.md?raw';
import ci from '../../.github/workflows/ci.yml?raw';

const TEMPLATE_ONLY = "github.repository == 'Psynapsyx/agentic-template-vite-ts-pw'";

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
});
