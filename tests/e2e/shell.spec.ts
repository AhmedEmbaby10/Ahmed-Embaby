import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const arMap = JSON.parse(readFileSync('src/content/ar.json', 'utf8')) as Record<string, string>;
const enMap = JSON.parse(readFileSync('src/content/en.json', 'utf8')) as Record<string, string>;

type Seed = Record<string, unknown>;

// idb-keyval's default store: DB "keyval-store", object store "keyval".
async function seedIdb(page: Page, values: Seed): Promise<void> {
  await page.evaluate(async (vals) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('keyval-store');
      req.onupgradeneeded = () => req.result.createObjectStore('keyval');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('keyval', 'readwrite');
      for (const [k, v] of Object.entries(vals)) tx.objectStore('keyval').put(v, k);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, values);
}

async function idbKeys(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('keyval-store');
      req.onupgradeneeded = () => req.result.createObjectStore('keyval');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const keys = await new Promise<IDBValidKey[]>((resolve, reject) => {
      const req = db.transaction('keyval').objectStore('keyval').getAllKeys();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return keys.map(String);
  });
}

const progressAt = (current: string, lang: 'ar' | 'en', log: unknown[] = []) => ({
  lang,
  classNames: ['pen', 'cup', 'book'],
  lessonDone: { '1.1': true, '1.2': false, '1.3': false, '1.4': false, end: false },
  current,
  log,
});
const model = { examples: { pen: [[1, 0, 0]], cup: [[0, 1, 0]], book: [[0, 0, 1]] } };

async function startAt(page: Page, current: string, lang: 'ar' | 'en', log: unknown[] = []) {
  await page.goto('/');
  await seedIdb(page, { progress: progressAt(current, lang, log), model });
  await page.reload();
}

test('first run asks language then shows intro in Arabic RTL', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('[data-screen="lang"]')).toBeVisible();
  await page.getByRole('button', { name: arMap['lang.ar'] }).click();
  await expect(page.locator('[data-screen="intro"]')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.getByText(arMap['intro.line'])).toBeVisible();
  await page.getByRole('button', { name: arMap['intro.start'] }).click();
  await expect(page.locator('[data-screen="1.1"]')).toBeVisible();
});

test('reload resumes at saved screen', async ({ page }) => {
  await startAt(page, '1.2', 'en');
  await expect(page.locator('[data-screen="1.2"]')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  // Back arrow leads to the finished lesson 1.1 only.
  await page.getByRole('button', { name: enMap['header.back'] }).click();
  await expect(page.locator('[data-screen="1.1"]')).toBeVisible();
  await expect(page.getByRole('button', { name: enMap['header.back'] })).toHaveCount(0);
  expect(await idbKeys(page)).toContain('model');
});

test('start over wipes data', async ({ page }) => {
  await startAt(page, '1.2', 'en');
  await page.getByRole('button', { name: enMap['header.settings'] }).click();
  await page.getByRole('button', { name: enMap['settings.startOver'] }).click();
  await expect(page.getByText(enMap['settings.confirmText'])).toBeVisible();
  await page.getByRole('button', { name: enMap['settings.confirmYes'] }).click();
  await expect(page.locator('[data-screen="lang"]')).toBeVisible();
  const keys = await idbKeys(page);
  expect(keys).not.toContain('progress');
  expect(keys).not.toContain('model');
});

test('switching language mid-unit flips dir and text', async ({ page }) => {
  await startAt(page, '1.2', 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.getByRole('button', { name: arMap['header.settings'] }).click();
  await page.getByRole('button', { name: enMap['lang.en'] }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.getByRole('button', { name: enMap['settings.close'] }).click();
  await expect(page.locator('[data-screen="1.2"]')).toBeVisible();
  await expect(page.getByRole('button', { name: enMap['header.settings'] })).toBeVisible();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
});

test('observer summary shows minutes, assessment and feedback', async ({ page }) => {
  const t0 = Date.UTC(2026, 10, 29, 9, 0, 0);
  await startAt(page, '1.2', 'en', [
    { at: t0, event: 'screen', detail: '1.1' },
    { at: t0 + 6 * 60000, event: 'screen', detail: '1.2' },
    { at: t0 + 7 * 60000, event: 'assessment', detail: 'cause=color;fix=many' },
    { at: t0 + 8 * 60000, event: 'feedback', detail: '😀' },
  ]);
  await page.getByRole('button', { name: enMap['header.settings'] }).click();
  await page.getByRole('button', { name: enMap['settings.observer'] }).click();
  const screen = page.locator('[data-screen="observer"]');
  await expect(screen).toBeVisible();
  await expect(screen.getByText('cause=color;fix=many').first()).toBeVisible();
  await expect(screen.locator('.observer-feedback')).toHaveText('😀');
  await expect(screen.locator('[data-lesson="1.1"] .observer-minutes')).toHaveText('6');
  await page.getByRole('button', { name: enMap['observer.back'] }).click();
  await expect(page.locator('[data-screen="1.2"]')).toBeVisible();
});
