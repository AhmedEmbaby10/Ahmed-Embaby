import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const enMap = JSON.parse(readFileSync('src/content/en.json', 'utf8')) as Record<string, string>;
const arMap = JSON.parse(readFileSync('src/content/ar.json', 'utf8')) as Record<string, string>;
const fill = (s: string, vars: Record<string, string | number>) =>
  s.replace(/\{(\w+)\}/g, (_m, k: string) => String(vars[k]));

type TestWindow = Window & { __noorTest?: { stubClass: number } };

/**
 * E2E-only hook: a stub embedder whose vector is chosen by the test, so the
 * fake camera (same picture every frame) still gives each class its own data.
 */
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

/** Chooses English, starts the unit and lands on lesson 1.1's naming step. */
async function openLesson(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: enMap['lang.en'] }).click();
  await page.getByRole('button', { name: enMap['intro.start'] }).click();
  await expect(page.locator('[data-screen="1.1"]')).toBeVisible();
}

const nameInput = (page: Page, n: number) =>
  page.getByLabel(fill(enMap['l11.nameLabel'], { n }), { exact: true });

/** Holds the capture button until `stop` returns true, then releases it. */
async function holdCapture(page: Page, until: () => Promise<void>): Promise<void> {
  const button = page.locator('.capture-button');
  await expect(button).toBeVisible();
  const box = (await button.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await until();
  await page.mouse.up();
}

const nextButton = (page: Page) => page.locator('.l11-next');

async function captureEnough(page: Page): Promise<void> {
  await holdCapture(page, () => expect(nextButton(page)).toBeEnabled({ timeout: 20000 }));
}

test('cannot continue with fewer than 15 images', async ({ page }) => {
  await stubEmbedder(page);
  await openLesson(page);
  await page.getByRole('button', { name: enMap['l11.namesGo'] }).click();
  await expect(page.locator('.camera-view video')).toBeVisible();
  await expect(nextButton(page)).toBeDisabled();

  // A short press takes only a few pictures.
  await holdCapture(page, () => page.waitForTimeout(300));
  const label = await page.locator('.capture-button').textContent();
  const n = Number(label!.match(/\d+/)![0]);
  expect(n).toBeGreaterThan(0);
  expect(n).toBeLessThan(15);
  await expect(page.locator('.capture-button')).toContainText(fill(enMap['capture.needMore'], { min: 15 }));
  await expect(nextButton(page)).toBeDisabled();

  await captureEnough(page);
  await expect(nextButton(page)).toBeEnabled();
});

test('duplicate or empty class names are handled', async ({ page }) => {
  await stubEmbedder(page);
  await openLesson(page);
  await nameInput(page, 1).fill('  Ball  ');
  await nameInput(page, 2).fill('ball');
  await page.getByRole('button', { name: enMap['l11.namesGo'] }).click();
  await expect(page.getByText(enMap['l11.nameTaken'])).toBeVisible();
  await expect(nameInput(page, 2)).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('.camera-view')).toHaveCount(0);

  // Names longer than 20 characters are cut by the field.
  await nameInput(page, 2).fill('a'.repeat(25));
  await expect(nameInput(page, 2)).toHaveValue('a'.repeat(20));
  await nameInput(page, 2).fill('Car');
  await page.getByRole('button', { name: enMap['l11.namesGo'] }).click();
  // The first thing keeps the trimmed name; the empty third uses the default.
  await expect(page.locator('.noor-line')).toContainText('Ball');
  await expect(page.locator('.l11-step')).toHaveText(fill(enMap['l11.step'], { i: 1 }));
  for (let i = 0; i < 2; i++) {
    await setStubClass(page, i);
    await captureEnough(page);
    await nextButton(page).click();
  }
  await expect(page.locator('.noor-line')).toContainText(enMap['l11.default3']);
});

test('full lesson with fake camera reaches live recognition and saves model', async ({ page }) => {
  await stubEmbedder(page);
  await openLesson(page);
  await expect(nameInput(page, 1)).toHaveAttribute('placeholder', enMap['l11.default1']);
  await page.getByRole('button', { name: enMap['l11.namesGo'] }).click();

  const names = [enMap['l11.default1'], enMap['l11.default2'], enMap['l11.default3']];
  for (let i = 0; i < 3; i++) {
    await expect(page.locator('.l11-step')).toHaveText(fill(enMap['l11.step'], { i: i + 1 }));
    await expect(page.locator('.noor-line')).toContainText(names[i]);
    await setStubClass(page, i);
    await captureEnough(page);
    await expect(page.locator('.l11-thumbs img').first()).toBeVisible();
    await nextButton(page).click();
  }

  await expect(page.getByText(enMap['l11.eating'])).toBeVisible();
  await expect(page.getByText(enMap['l11.liveIntro'])).toBeVisible({ timeout: 5000 });

  // Noor names whichever class the (stubbed) picture matches.
  await setStubClass(page, 1);
  await expect(page.locator('.l11-live-label')).toHaveText(names[1]);
  await setStubClass(page, 2);
  await expect(page.locator('.l11-live-label')).toHaveText(names[2]);

  await page.getByRole('button', { name: enMap['l11.liveDone'] }).click();
  await expect(page.getByText(enMap['l11.discover'])).toBeVisible();
  await page.getByRole('button', { name: enMap['l11.finish'] }).click();
  await expect(page.locator('[data-screen="1.2"]')).toBeVisible();

  const model = (await readIdb(page, 'model')) as { examples: Record<string, number[][]> };
  expect(Object.keys(model.examples).sort()).toEqual([...names].sort());
  for (const name of names) {
    expect(model.examples[name].length).toBeGreaterThanOrEqual(15);
    expect(model.examples[name].length).toBeLessThanOrEqual(30);
  }
  const progress = (await readIdb(page, 'progress')) as {
    classNames: string[];
    lessonDone: Record<string, boolean>;
  };
  expect(progress.classNames).toEqual(names);
  expect(progress.lessonDone['1.1']).toBe(true);
  // The lesson's camera is released when the lesson ends (1.2 opens its own).
  await expect(page.locator('.l11-camera video')).toHaveCount(0);
});

test('lesson runs in Arabic with the real model', async ({ page }) => {
  test.setTimeout(120000);
  // The real model, WebGL and capture thumbnails must all work under the page's CSP.
  await page.addInitScript(() => {
    const w = window as Window & { __cspViolations?: string[] };
    w.__cspViolations = [];
    document.addEventListener('securitypolicyviolation', (e) => {
      w.__cspViolations!.push(`${e.effectiveDirective} ${e.blockedURI}`);
    });
  });
  await page.goto('/');
  await page.getByRole('button', { name: arMap['lang.ar'] }).click();
  await page.getByRole('button', { name: arMap['intro.start'] }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.getByRole('button', { name: arMap['l11.namesGo'] }).click({ timeout: 60000 });
  for (let i = 0; i < 3; i++) {
    await holdCapture(page, () => expect(nextButton(page)).toBeEnabled({ timeout: 60000 }));
    await nextButton(page).click();
  }
  const names = [arMap['l11.default1'], arMap['l11.default2'], arMap['l11.default3']];
  const live = page.locator('.l11-live-label');
  await expect(live).not.toBeEmpty({ timeout: 20000 });
  expect(names).toContain(await live.textContent());
  const violations = await page.evaluate(
    () => (window as Window & { __cspViolations?: string[] }).__cspViolations,
  );
  expect(violations).toEqual([]);
});

/** Runs lesson 1.1 to the end with default names; leaves the app on 1.2. */
async function finishLesson(page: Page): Promise<void> {
  await page.getByRole('button', { name: enMap['l11.namesGo'] }).click();
  for (let i = 0; i < 3; i++) {
    await setStubClass(page, i);
    await captureEnough(page);
    await nextButton(page).click();
  }
  await page.getByRole('button', { name: enMap['l11.liveDone'] }).click({ timeout: 5000 });
  await page.getByRole('button', { name: enMap['l11.finish'] }).click();
  await expect(page.locator('[data-screen="1.2"]')).toBeVisible();
}

test('going back to a finished 1.1 keeps the trained Noor without recapturing', async ({ page }) => {
  await stubEmbedder(page);
  await openLesson(page);
  await finishLesson(page);
  const before = await readIdb(page, 'model');

  await page.getByRole('button', { name: enMap['header.back'] }).click();
  await expect(page.locator('[data-screen="1.1"]')).toBeVisible();
  await expect(page.getByText(enMap['l11.welcomeBack'])).toBeVisible();
  // A reload on 1.1 offers the same choice (once the shell has stored the move back).
  await expect.poll(async () => ((await readIdb(page, 'progress')) as { current: string }).current).toBe('1.1');
  await page.reload();
  await expect(page.getByText(enMap['l11.welcomeBack'])).toBeVisible();
  await expect(page.getByRole('button', { name: enMap['l11.teachAgain'] })).toBeVisible();
  await page.getByRole('button', { name: enMap['l11.keepNoor'] }).click();

  await setStubClass(page, 2);
  await expect(page.locator('.l11-live-label')).toHaveText(enMap['l11.default3']);
  await expect(page.locator('.capture-button')).toHaveCount(0);
  await page.getByRole('button', { name: enMap['l11.liveDone'] }).click();
  await page.getByRole('button', { name: enMap['l11.finish'] }).click();
  await expect(page.locator('[data-screen="1.2"]')).toBeVisible();
  expect(await readIdb(page, 'model')).toEqual(before);
});

test('teach Noor again leaves the saved Noor until the lesson is finished', async ({ page }) => {
  await stubEmbedder(page);
  await openLesson(page);
  await finishLesson(page);
  const before = await readIdb(page, 'model');

  await page.getByRole('button', { name: enMap['header.back'] }).click();
  await page.getByRole('button', { name: enMap['l11.teachAgain'] }).click();
  // The saved names are filled in for the child.
  await expect(nameInput(page, 1)).toHaveValue(enMap['l11.default1']);
  await page.getByRole('button', { name: enMap['l11.namesGo'] }).click();
  await setStubClass(page, 0);
  await captureEnough(page);
  // Leaving halfway: the old Noor is still the one that is saved and restored.
  await page.reload();
  await expect(page.getByText(enMap['l11.welcomeBack'])).toBeVisible();
  expect(await readIdb(page, 'model')).toEqual(before);
});

test('flipping the camera mid-hold stops taking pictures', async ({ page }) => {
  await stubEmbedder(page);
  await openLesson(page);
  await page.getByRole('button', { name: enMap['l11.namesGo'] }).click();
  const capture = page.locator('.capture-button');
  await expect(capture).toBeEnabled();
  // A second finger: the capture is still held when flip is tapped.
  await capture.dispatchEvent('pointerdown');
  await expect(capture).toContainText(/[1-9]/);
  await page.locator('.camera-flip').dispatchEvent('click');
  const count = () => capture.textContent().then((s) => Number(s!.match(/\d+/)?.[0] ?? 0));
  const afterFlip = await count();
  await page.waitForTimeout(600);
  expect(await count()).toBe(afterFlip);
  expect(afterFlip).toBeLessThan(30);
});
