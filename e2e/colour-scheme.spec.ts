import { expect, test } from '@playwright/test';

// Must match --page-background in src/style.css.
const schemes = [
  { colorScheme: 'light', background: 'rgb(255, 255, 255)', text: 'rgb(26, 26, 26)' },
  { colorScheme: 'dark', background: 'rgb(18, 18, 18)', text: 'rgb(236, 236, 236)' },
] as const;

for (const { colorScheme, background, text } of schemes) {
  test(`uses the ${colorScheme} background and text colours in ${colorScheme} mode`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto('./');

    const body = page.locator('body');
    await expect(body).toHaveCSS('background-color', background);
    await expect(body).toHaveCSS('color', text);
  });
}
