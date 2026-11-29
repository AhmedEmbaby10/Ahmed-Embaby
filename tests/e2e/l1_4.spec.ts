import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const enMap = JSON.parse(readFileSync('src/content/en.json', 'utf8')) as Record<string, string>;
const fill = (s: string, vars: Record<string, string | number>) =>
  s.replace(/\{(\w+)\}/g, (_m, k: string) => String(vars[k]));

type Hooks = { stubClass: number; forceFallback?: boolean };
type TestWindow = Window & { __noorTest?: Hooks };
type SavedModel = { examples: Record<string, number[][]> };

/** E2E-only hook: a stub embedder whose vector is chosen by the test. */
async function stubEmbedder(page: Page, forceFallback = false): Promise<void> {
  await page.addInitScript((force) => {
    const hooks = {
      stubClass: 0,
      forceFallback: force,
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
  }, forceFallback);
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

const counts = async (page: Page) => {
  const m = (await readIdb(page, 'model')) as SavedModel;
  return Object.fromEntries(Object.entries(m.examples).map(([k, v]) => [k, v.length]));
};

async function holdCapture(page: Page, until: () => Promise<void>): Promise<void> {
  const button = page.locator('.capture-button');
  await expect(button).toBeVisible();
  const box = (await button.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await until();
  await page.mouse.up();
}

const NAMES = [enMap['l11.default1'], enMap['l11.default2'], enMap['l11.default3']];

/** Language, start, then lessons 1.1 to 1.3 with default names; ends on 1.4. */
async function reachLesson14(page: Page): Promise<void> {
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
  for (let i = 0; i < 3; i++) {
    await setStubClass(page, i);
    await holdCapture(page, () => expect(page.locator('.l12-next')).toBeEnabled({ timeout: 20000 }));
    await page.locator('.l12-next').click();
  }
  await page.getByRole('button', { name: enMap['l12.finish'] }).click();
  await page.getByRole('button', { name: enMap['l13.dropDone'] }).click();
  await page.getByRole('button', { name: enMap['l13.toUnknown'] }).click();
  await page.getByRole('button', { name: fill(enMap['l13.noorSaid'], { name: NAMES[0] }) }).click();
  await page.getByRole('button', { name: enMap['l13.finish'] }).click();
  await expect(page.locator('[data-screen="1.4"]')).toBeVisible();
}

/** The class Noor will forget: the one with the most pictures, ties to the first. */
function weakIndex(c: Record<string, number>): number {
  let best = 0;
  NAMES.forEach((n, i) => {
    if (c[n] > c[NAMES[best]]) best = i;
  });
  return best;
}

/** Holds the capture button until the step's next button can be pressed, then presses it. */
async function captureAndNext(page: Page): Promise<void> {
  const next = page.locator('.l14-next');
  await holdCapture(page, () => expect(next).toBeEnabled({ timeout: 20000 }));
  await next.dblclick();
}

async function pickCauses(page: Page, name: string): Promise<void> {
  // A wrong card gets a kind nudge, and the child can try again.
  await page.getByRole('button', { name: enMap['l14.cause.light'] }).click();
  await expect(page.getByText(enMap['l14.notQuite'])).toBeVisible();
  await page.getByRole('button', { name: enMap['l14.cause.few'] }).dblclick();
  await expect(page.getByText(fill(enMap['l14.rightCause'], { name }))).toBeVisible();
  await page.getByRole('button', { name: enMap['l14.toFix'] }).dblclick();
}

async function fixAndFinish(page: Page, weak: number, before: Record<string, number>): Promise<void> {
  await setStubClass(page, weak);
  await captureAndNext(page);
  // Retest the weak class.
  await captureAndNext(page);
  await expect(page.getByText(fill(enMap['l14.beforeAfter'], { before: 0, after: 10, total: 10 }))).toBeVisible();
  await page.getByRole('button', { name: enMap['l14.finish'] }).dblclick();
  await expect(page.locator('[data-screen="end"]')).toBeVisible();

  await expect
    .poll(async () => ((await readIdb(page, 'progress')) as { lessonDone: Record<string, boolean> }).lessonDone['1.4'])
    .toBe(true);
  const after = await counts(page);
  expect(Object.keys(after)).toEqual(NAMES);
  NAMES.forEach((n, i) => {
    if (i === weak) expect(after[n]).toBeGreaterThanOrEqual(3 + 15);
    else expect(after[n]).toBe(before[n]);
  });
}

test('lesson completes when Noor makes mistakes right away', async ({ page }) => {
  await stubEmbedder(page);
  await reachLesson14(page);
  const before = await counts(page);
  const weak = weakIndex(before);
  const name = NAMES[weak];

  await expect(page.getByText(fill(enMap['l14.forgot'], { name, n: before[name] - 3 }))).toBeVisible();
  await page.getByRole('button', { name: enMap['l14.startTest'] }).dblclick();
  await setStubClass(page, weak);
  await captureAndNext(page);
  await expect(page.getByText(fill(enMap['l14.mistakes'], { correct: 0, total: 10 }))).toBeVisible();
  await pickCauses(page, name);
  await fixAndFinish(page, weak, before);
});

test('lesson completes with fallback path', async ({ page }) => {
  await stubEmbedder(page, true);
  await reachLesson14(page);
  const before = await counts(page);
  const weak = weakIndex(before);
  const name = NAMES[weak];

  await page.getByRole('button', { name: enMap['l14.startTest'] }).click();
  await setStubClass(page, weak);
  await captureAndNext(page);

  // Noor did too well: add a look-alike with only 3 pictures, then test again.
  await expect(page.getByText(fill(enMap['l14.fallbackIntro'], { name }))).toBeVisible();
  await page.getByRole('button', { name: enMap['l14.fallbackGo'] }).dblclick();
  await captureAndNext(page);
  await captureAndNext(page);
  await expect(page.getByText(fill(enMap['l14.mistakes'], { correct: 0, total: 10 }))).toBeVisible();
  await pickCauses(page, name);
  await fixAndFinish(page, weak, before);
});

test('leaving midway keeps the saved Noor whole', async ({ page }) => {
  await stubEmbedder(page);
  await reachLesson14(page);
  const before = await counts(page);
  await page.getByRole('button', { name: enMap['l14.startTest'] }).click();
  await setStubClass(page, weakIndex(before));
  await captureAndNext(page);
  await page.reload();
  await expect(page.locator('[data-screen="1.4"]')).toBeVisible();
  expect(await counts(page)).toEqual(before);
});

test('a finished 1.4 offers to continue or do it again', async ({ page }) => {
  await stubEmbedder(page);
  await reachLesson14(page);
  const before = await counts(page);
  const weak = weakIndex(before);
  await page.getByRole('button', { name: enMap['l14.startTest'] }).click();
  await setStubClass(page, weak);
  await captureAndNext(page);
  await pickCauses(page, NAMES[weak]);
  await fixAndFinish(page, weak, before);

  await page.getByRole('button', { name: enMap['header.back'] }).click();
  await expect(page.getByText(enMap['l14.welcomeBack'])).toBeVisible();
  await expect(page.getByRole('button', { name: enMap['l14.continue'] })).toBeVisible();
  await page.getByRole('button', { name: enMap['l14.again'] }).click();
  await expect(page.getByRole('button', { name: enMap['l14.startTest'] })).toBeVisible();
});
