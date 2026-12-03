import { expect, test } from '@playwright/test';

test('loads the home page with title and heading', async ({ page }) => {
  await page.goto('./');

  await expect(page).toHaveTitle('Agentic Template');
  await expect(page.getByRole('heading', { level: 1, name: 'Agentic Template' })).toBeVisible();
});
