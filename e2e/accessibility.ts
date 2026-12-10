import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

// The WCAG 2.1 level A and AA rules. axe finds roughly a third to a half of
// accessibility problems, so a clean scan is not proof the page is accessible:
// keyboard tests and manual checks are still needed.
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

/**
 * Scans the page in its current state with axe and fails on any violation.
 * Call it after a test has put the page in the state to check (menu open,
 * results shown, ...). The failure message lists each violation's rule,
 * impact and the elements involved.
 */
export async function expectNoAccessibilityViolations(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();

  const report = violations
    .map((violation) => {
      const elements = violation.nodes.map((node) => `    - ${node.target.join(' ')}`).join('\n');
      return `${violation.id} (${violation.impact ?? 'unknown impact'}): ${violation.help}\n${elements}`;
    })
    .join('\n\n');

  expect(violations, `Accessibility violations:\n\n${report}`).toEqual([]);
}
