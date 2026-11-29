import { expect, test } from '@playwright/test';

test('app shell has #app', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#app')).toBeAttached();
});

test('page carries a same-origin-only Content-Security-Policy', async ({ page }) => {
  await page.goto('/');
  const csp = await page
    .locator('meta[http-equiv="Content-Security-Policy"]')
    .getAttribute('content');
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("connect-src 'self'");
  expect(csp).not.toContain("'unsafe-eval'");
});
