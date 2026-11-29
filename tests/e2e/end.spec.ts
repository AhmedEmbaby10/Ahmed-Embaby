import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const enMap = JSON.parse(readFileSync('src/content/en.json', 'utf8')) as Record<string, string>;
const arMap = JSON.parse(readFileSync('src/content/ar.json', 'utf8')) as Record<string, string>;

type LogEntry = { at: number; event: string; detail?: string };

async function seed(page: Page, lang: 'ar' | 'en', endDone: boolean, childName?: string): Promise<void> {
  await page.goto('/');
  const progress = {
    lang,
    childName,
    classNames: ['pen', 'cup', 'book'],
    lessonDone: { '1.1': true, '1.2': true, '1.3': true, '1.4': true, end: endDone },
    current: 'end',
    log: [],
  };
  await page.evaluate(async (p) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('keyval-store');
      req.onupgradeneeded = () => req.result.createObjectStore('keyval');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('keyval', 'readwrite');
      tx.objectStore('keyval').put(p, 'progress');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, progress);
  await page.reload();
}

async function stored(page: Page): Promise<{ childName?: string; lessonDone: { end: boolean }; log: LogEntry[] }> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('keyval-store');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const v = await new Promise<never>((resolve, reject) => {
      const req = db.transaction('keyval').objectStore('keyval').get('progress');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return v;
  });
}

const choice = (page: Page, id: string) => page.locator(`[data-choice="${id}"]`);
const events = async (page: Page, name: string) => (await stored(page)).log.filter((e) => e.event === name);

async function toFix(page: Page, name = ''): Promise<void> {
  if (name) await page.locator('.end-name').fill(name);
  await page.getByRole('button', { name: enMap['end.nameNext'] }).click();
  await expect(page.locator('.fixnoor-picture')).toBeVisible();
}

test('assessment answer is logged and visible in observer summary', async ({ page }) => {
  await seed(page, 'en', false);
  await expect(page.locator('[data-screen="end"]')).toBeVisible();
  await toFix(page);

  // A wrong first cause gets a kind hint, never a red mark, and can be retried.
  await choice(page, 'few').click();
  await expect(page.getByText(enMap['end.causeWrong'])).toBeVisible();
  await expect(choice(page, 'few')).toBeDisabled();
  await choice(page, 'color').click();
  await expect(page.getByText(enMap['end.causeRight'])).toBeVisible();
  await page.getByRole('button', { name: enMap['end.continue'] }).click();

  await choice(page, 'many').click();
  await page.getByRole('button', { name: enMap['end.continue'] }).click();

  // Only the FIRST answer to each question is the assessment.
  await expect.poll(async () => (await events(page, 'assessment')).map((e) => e.detail)).toEqual(['cause=few;fix=many']);
  expect((await events(page, 'assessment.retry')).map((e) => e.detail)).toEqual(['cause=color']);

  await page.getByRole('button', { name: enMap['end.feedback.yes'] }).click();
  await page.getByRole('button', { name: enMap['header.settings'] }).click();
  await page.getByRole('button', { name: enMap['settings.observer'] }).click();
  const screen = page.locator('[data-screen="observer"]');
  await expect(screen.locator('.observer-assessment')).toHaveText('cause=few;fix=many');
});

test('feedback emoji logged', async ({ page }) => {
  await seed(page, 'en', false);
  await toFix(page);
  await choice(page, 'color').click();
  await page.getByRole('button', { name: enMap['end.continue'] }).click();
  // The child may ask Noor to show the answer instead of guessing again.
  await choice(page, 'bright').click();
  await page.getByRole('button', { name: enMap['end.showAnswer'] }).click();
  await expect(page.getByText(enMap['end.fixReveal'])).toBeVisible();
  await page.getByRole('button', { name: enMap['end.continue'] }).click();
  await expect.poll(async () => (await events(page, 'assessment')).map((e) => e.detail)).toEqual(['cause=color;fix=bright']);

  await page.getByRole('button', { name: enMap['end.feedback.maybe'] }).click();
  await expect(page.locator('.end-certificate')).toBeVisible();
  await expect.poll(async () => (await events(page, 'feedback')).map((e) => e.detail)).toEqual(['😐']);
  expect((await stored(page)).lessonDone.end).toBe(true);

  await page.getByRole('button', { name: enMap['header.settings'] }).click();
  await page.getByRole('button', { name: enMap['settings.observer'] }).click();
  await expect(page.locator('[data-screen="observer"] .observer-feedback')).toHaveText('😐');
});

test('name is optional, trimmed, limited to 20 characters and kept on the device', async ({ page }) => {
  await seed(page, 'en', false);
  const input = page.locator('.end-name');
  await input.fill('x'.repeat(30));
  expect(await input.inputValue()).toHaveLength(20);
  await input.fill('  Sara  ');
  await toFix(page);
  await expect.poll(async () => (await stored(page)).childName).toBe('Sara');
  await choice(page, 'color').click();
  await page.getByRole('button', { name: enMap['end.continue'] }).click();
  await choice(page, 'many').click();
  await page.getByRole('button', { name: enMap['end.continue'] }).click();
  await page.getByRole('button', { name: enMap['end.feedback.yes'] }).click();
  await expect(page.locator('.end-cert-name')).toHaveText('Sara');
  await expect(page.locator('.end-parent')).toContainText(enMap['end.home']);
  await expect(page.locator('.end-parent')).toContainText(enMap['end.dinner']);
});

test('skipping the name gives a certificate without one', async ({ page }) => {
  await seed(page, 'en', false);
  await toFix(page);
  await choice(page, 'color').click();
  await page.getByRole('button', { name: enMap['end.continue'] }).click();
  await choice(page, 'many').click();
  await page.getByRole('button', { name: enMap['end.continue'] }).click();
  await page.getByRole('button', { name: enMap['end.feedback.no'] }).click();
  await expect(page.locator('.end-cert-name')).toHaveCount(0);
  await expect(page.locator('.end-cert-text')).toHaveText(enMap['end.certTextNoName']);
  await expect.poll(async () => (await stored(page)).lessonDone.end).toBe(true);
  expect((await stored(page)).childName).toBeUndefined();
});

test('finished unit shows certificate and parent card, and the assessment can be retaken', async ({ page }) => {
  await seed(page, 'ar', true, 'سارة');
  await expect(page.locator('.end-certificate')).toBeVisible();
  await expect(page.locator('.end-cert-name')).toHaveText('سارة');
  await expect(page.locator('.end-parent')).toContainText(arMap['end.home']);
  await expect(page.locator('.fixnoor-picture')).toHaveCount(0);

  await page.getByRole('button', { name: arMap['end.retake'] }).click();
  await expect(page.locator('.fixnoor-picture')).toBeVisible();
  await choice(page, 'few').click();
  await page.getByRole('button', { name: arMap['end.showAnswer'] }).click();
  await page.getByRole('button', { name: arMap['end.continue'] }).click();
  await choice(page, 'many').click();
  await page.getByRole('button', { name: arMap['end.continue'] }).click();
  await expect(page.locator('.end-certificate')).toBeVisible();
  // A retake never replaces the first answer.
  expect(await events(page, 'assessment')).toHaveLength(0);
  expect((await events(page, 'assessment.retake')).map((e) => e.detail)).toEqual(['cause=few;fix=many']);
});
