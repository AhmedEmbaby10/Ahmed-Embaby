import { expect, test } from '@playwright/test';

test('app shell has #app', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#app')).toBeAttached();
});
