import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const enMap = JSON.parse(readFileSync('src/content/en.json', 'utf8')) as Record<string, string>;
const fill = (s: string, vars: Record<string, string | number>) =>
  s.replace(/\{(\w+)\}/g, (_m, k: string) => String(vars[k]));

type TestWindow = Window & { __noorTest?: { stubClass: number } };

/** E2E-only hook: a stub embedder whose vector is chosen by the test. */
async function stubEmbedder(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const hooks = {
      stubClass: 0,
      embedder: {
        embed: () => {
          const v = new Float32Array(1280);
          v[hooks.stubClass] = 1;
          v[1279] = 0.1;
          return v;
        },
      },
    };
    (window as TestWindow).__noorTest = hooks;
  });
}

const setStubClass = (page: Page, i: number) =>
  page.evaluate((n) => ((window as TestWindow).__noorTest!.stubClass = n), i);

async function readIdb(page: Page, key: string): Promise<unknown> {
  return page.evaluate(async (k) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('keyval-store');
      req.onupgradeneeded = () => req.result.createObjectStore('keyval');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const value = await new Promise<unknown>((resolve, reject) => {
      const req = db.transaction('keyval').objectStore('keyval').get(k);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return value;
  }, key);
}

async function holdCapture(page: Page, until: () => Promise<void>): Promise<void> {
  const button = page.locator('.capture-button');
  await expect(button).toBeVisible();
  const box = (await button.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await until();
  await page.mouse.up();
}

/** Language, start, then lesson 1.1 with default names; ends on 1.2. */
async function reachLesson12(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: enMap['lang.en'] }).click();
  await page.getByRole('button', { name: enMap['intro.start'] }).click();
  await page.getByRole('button', { name: enMap['l11.namesGo'] }).click();
  for (let i = 0; i < 3; i++) {
    await setStubClass(page, i);
    await holdCapture(page, () => expect(page.locator('.l11-next')).toBeEnabled({ timeout: 20000 }));
    await page.locator('.l11-next').click();
  }
  await page.getByRole('button', { name: enMap['l11.liveDone'] }).click({ timeout: 5000 });
  await page.getByRole('button', { name: enMap['l11.finish'] }).click();
  await expect(page.locator('[data-screen="1.2"]')).toBeVisible();
}

const nextButton = (page: Page) => page.locator('.l12-next');

/** Takes the 5 test frames for each thing, then asks Noor to answer. */
async function takeTests(page: Page): Promise<void> {
  for (let i = 0; i < 3; i++) {
    await expect(page.locator('.l12-step')).toHaveText(fill(enMap['l12.step'], { i: i + 1 }));
    await setStubClass(page, i);
    await holdCapture(page, () => expect(nextButton(page)).toBeEnabled({ timeout: 20000 }));
    // Exactly 5 test pictures, then the button stops taking more.
    await expect(page.locator('.capture-button')).toContainText(fill(enMap['capture.count'], { n: 5 }));
    await nextButton(page).click();
  }
}

test('test frames do not change the model', async ({ page }) => {
  await stubEmbedder(page);
  await reachLesson12(page);
  const before = (await readIdb(page, 'model')) as { examples: Record<string, number[][]> };
  const counts = Object.fromEntries(Object.entries(before.examples).map(([k, v]) => [k, v.length]));

  await takeTests(page);
  await expect(page.locator('.l12-result')).toBeVisible();
  await page.getByRole('button', { name: enMap['l12.finish'] }).click();
  await expect(page.locator('[data-screen="1.3"]')).toBeVisible();

  const after = (await readIdb(page, 'model')) as { examples: Record<string, number[][]> };
  expect(Object.fromEntries(Object.entries(after.examples).map(([k, v]) => [k, v.length]))).toEqual(counts);
  expect(after).toEqual(before);
});

test('result shows correct of total 15 with a breakdown', async ({ page }) => {
  await stubEmbedder(page);
  await reachLesson12(page);
  await takeTests(page);

  await expect(page.getByText(fill(enMap['l12.result'], { correct: 15, total: 15 }))).toBeVisible();
  for (const key of ['l11.default1', 'l11.default2', 'l11.default3']) {
    await expect(page.locator('.l12-breakdown')).toContainText(
      fill(enMap['l12.breakdown'], { name: enMap[key], correct: 5, total: 5 }),
    );
  }
  await expect(page.getByText(enMap['l12.discover'])).toBeVisible();
  await page.getByRole('button', { name: enMap['l12.finish'] }).click();
  await expect
    .poll(async () => ((await readIdb(page, 'progress')) as { lessonDone: Record<string, boolean> }).lessonDone['1.2'])
    .toBe(true);
});

test('a finished 1.2 offers to continue or test again', async ({ page }) => {
  await stubEmbedder(page);
  await reachLesson12(page);
  await takeTests(page);
  await page.getByRole('button', { name: enMap['l12.finish'] }).click();
  await expect(page.locator('[data-screen="1.3"]')).toBeVisible();

  await page.getByRole('button', { name: enMap['header.back'] }).click();
  await expect(page.getByText(enMap['l12.welcomeBack'])).toBeVisible();
  await expect(page.getByRole('button', { name: enMap['l12.continue'] })).toBeVisible();
  await page.getByRole('button', { name: enMap['l12.testAgain'] }).click();
  await expect(page.locator('.l12-step')).toHaveText(fill(enMap['l12.step'], { i: 1 }));
});

test('without a trained Noor, Noor asks to be taught first', async ({ page }) => {
  await stubEmbedder(page);
  await page.goto('/');
  await page.getByRole('button', { name: enMap['lang.en'] }).click();
  await page.getByRole('button', { name: enMap['intro.start'] }).click();
  await expect(page.locator('[data-screen="1.1"]')).toBeVisible();
  await expect.poll(async () => ((await readIdb(page, 'progress')) as { current: string }).current).toBe('1.1');
  // Pretend the child arrived at 1.2 with no saved model.
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('keyval-store');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const tx = db.transaction('keyval', 'readwrite');
    const store = tx.objectStore('keyval');
    const p = await new Promise<Record<string, unknown>>((resolve) => {
      const r = store.get('progress');
      r.onsuccess = () => resolve(r.result);
    });
    p.current = '1.2';
    store.put(p, 'progress');
    store.delete('model');
    await new Promise((resolve) => (tx.oncomplete = resolve));
    db.close();
  });
  await page.reload();
  await expect(page.locator('[data-screen="1.2"]')).toBeVisible();
  await expect(page.getByText(enMap['l12.needTeaching'])).toBeVisible();
  await expect(page.locator('.capture-button')).toHaveCount(0);
  await page.getByRole('button', { name: enMap['l12.goTeach'] }).click();
  await expect(page.locator('[data-screen="1.1"]')).toBeVisible();
});
