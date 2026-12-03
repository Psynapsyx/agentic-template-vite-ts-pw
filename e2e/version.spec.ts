import { expect, test } from '@playwright/test';
import packageJson from '../package.json' with { type: 'json' };

test('shows the version and the commit under test in the footer', async ({ page }) => {
  // Set in playwright.config.ts from `git rev-parse --short HEAD`; null outside a git checkout.
  const commit: unknown = test.info().config.metadata.appCommit;
  const expected =
    typeof commit === 'string' ? `v${packageJson.version} (${commit})` : `v${packageJson.version}`;

  await page.goto('./');

  // A top-level <footer> has the implicit ARIA role "contentinfo".
  await expect(page.getByRole('contentinfo')).toHaveText(expected);
});
