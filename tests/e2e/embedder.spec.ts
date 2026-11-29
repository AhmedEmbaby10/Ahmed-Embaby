import { expect, test } from '@playwright/test';

function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

test('embedder returns 1280 numbers and makes no outside requests', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const urls: string[] = [];
  page.on('request', (req) => urls.push(req.url()));

  await page.goto('/tests/e2e/fixture.html');
  const { red1, red2, blue } = await page.evaluate(() => window.__noorFixture.embedColors());

  expect(red1).toHaveLength(1280);
  expect(red2).toHaveLength(1280);
  expect(blue).toHaveLength(1280);

  const redRed = cosine(red1, red2);
  const redBlue = cosine(red1, blue);
  expect(redRed).toBeGreaterThan(0.99);
  expect(redBlue).toBeLessThan(redRed);

  expect(urls.length).toBeGreaterThan(0);
  for (const url of urls) {
    expect(new URL(url).origin, url).toBe(origin);
  }
});
