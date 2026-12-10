import { test } from '@playwright/test';
import { expectNoAccessibilityViolations } from './accessibility.ts';

// Contrast problems often show up in only one colour scheme, so scan both.
for (const colorScheme of ['light', 'dark'] as const) {
  test(`home page has no axe violations in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto('./');

    await expectNoAccessibilityViolations(page);
  });
}
