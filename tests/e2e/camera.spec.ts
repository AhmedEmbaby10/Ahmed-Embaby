import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const enMap = JSON.parse(readFileSync('src/content/en.json', 'utf8')) as Record<string, string>;

test("camera denied shows Noor's message and retry", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException('denied', 'NotAllowedError'));
  });
  await page.goto('/tests/e2e/fixture.html');
  await page.evaluate(() => window.__noorFixture.mountCapture());
  await expect(page.getByText(enMap['camera.denied'])).toBeVisible();
  await expect(page.locator('.noor-slot')).toHaveCount(1);
  await expect(page.getByRole('button', { name: enMap['camera.retry'] })).toBeVisible();
});

test('holding capture with fake camera counts up to 30', async ({ page }) => {
  await page.goto('/tests/e2e/fixture.html');
  await page.evaluate(() => window.__noorFixture.mountCapture());
  const button = page.locator('.capture-button');
  await expect(button).toBeVisible();
  const box = (await button.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(page.locator('#frame-count')).toHaveText('30', { timeout: 15000 });
  await page.waitForTimeout(500);
  await expect(page.locator('#frame-count')).toHaveText('30');
  await page.mouse.up();
});
