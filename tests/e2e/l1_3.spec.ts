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

/** Finishes 1.2 quickly; ends on 1.3. */
async function reachLesson13(page: Page): Promise<void> {
  await reachLesson12(page);
  for (let i = 0; i < 3; i++) {
    await setStubClass(page, i);
    await holdCapture(page, () => expect(nextButton(page)).toBeEnabled({ timeout: 20000 }));
    await nextButton(page).click();
  }
  await page.getByRole('button', { name: enMap['l12.finish'] }).click();
  await expect(page.locator('[data-screen="1.3"]')).toBeVisible();
}

test('live bars show one row per thing and total 100', async ({ page }) => {
  await stubEmbedder(page);
  await reachLesson13(page);
  await expect(page.locator('.conf-row')).toHaveCount(3);
  await setStubClass(page, 1);
  await expect
    .poll(async () => {
      const t = await page.locator('.conf-value').allTextContents();
      return t.map((s) => parseInt(s, 10)).reduce((a, b) => a + b, 0);
    })
    .toBe(100);
});

test('lesson 1.3 finishes, explains the unknown object and saves', async ({ page }) => {
  await stubEmbedder(page);
  await reachLesson13(page);

  const drop = page.getByRole('button', { name: enMap['l13.dropDone'] });
  await expect(drop).toBeVisible();
  await drop.dblclick();
  await expect(page.getByText(enMap['l13.dropYes']).or(page.getByText(enMap['l13.dropNo']))).toBeVisible();
  await page.getByRole('button', { name: enMap['l13.toUnknown'] }).click();

  // Something never taught: the stub gives a vector unlike all three.
  await setStubClass(page, 5);
  await expect(page.getByText(enMap['l13.unknownTask'])).toBeVisible();
  const said = page.getByRole('button', { name: fill(enMap['l13.noorSaid'], { name: enMap['l11.default1'] }) });
  await expect(said).toBeVisible();
  await said.click();
  await expect(page.locator('[data-expression="surprised"]')).toBeVisible();
  await expect(page.getByText(enMap['l13.discover'])).toBeVisible();

  await page.getByRole('button', { name: enMap['l13.finish'] }).click();
  await expect(page.locator('[data-screen="1.4"]')).toBeVisible();
  await expect
    .poll(async () => ((await readIdb(page, 'progress')) as { lessonDone: Record<string, boolean> }).lessonDone['1.3'])
    .toBe(true);
});

test('a finished 1.3 offers to continue or do it again', async ({ page }) => {
  await stubEmbedder(page);
  await reachLesson13(page);
  await page.getByRole('button', { name: enMap['l13.dropDone'] }).click();
  await page.getByRole('button', { name: enMap['l13.toUnknown'] }).click();
  await page.getByRole('button', { name: fill(enMap['l13.noorSaid'], { name: enMap['l11.default1'] }) }).click();
  await page.getByRole('button', { name: enMap['l13.finish'] }).click();
  await expect(page.locator('[data-screen="1.4"]')).toBeVisible();

  await page.getByRole('button', { name: enMap['header.back'] }).click();
  await expect(page.getByText(enMap['l13.welcomeBack'])).toBeVisible();
  await expect(page.getByRole('button', { name: enMap['l13.continue'] })).toBeVisible();
  await page.getByRole('button', { name: enMap['l13.again'] }).click();
  await expect(page.getByRole('button', { name: enMap['l13.dropDone'] })).toBeVisible();
});
