// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const { loadEmbedder } = vi.hoisted(() => ({
  loadEmbedder: vi.fn(async () => ({ embed: () => new Float32Array(1280) })),
}));
vi.mock('../../src/ml/embedder', () => ({ loadEmbedder }));

import { registerScreen, startApp, type AppCtx } from '../../src/app';
import { resetAll, saveProgress } from '../../src/storage';
import { newProgress } from '../../src/state';
import { getLang } from '../../src/i18n';

let ctx: AppCtx | undefined;
const capture = (root: HTMLElement, c: AppCtx) => {
  ctx = c;
  root.textContent = 'lesson';
};

beforeEach(async () => {
  await resetAll();
  ctx = undefined;
  loadEmbedder.mockClear();
  document.body.innerHTML = '<div id="app"></div>';
  registerScreen('lang', capture);
  registerScreen('1.2', capture);
});

describe('startApp', () => {
  it('sets the saved language before the first screen renders', async () => {
    const p = newProgress('en');
    p.current = '1.2';
    await saveProgress(p);
    await startApp(document.getElementById('app')!);
    expect(getLang()).toBe('en');
    expect(document.documentElement.dir).toBe('ltr');
    expect(ctx?.progress.current).toBe('1.2');
  });

  it('defaults to Arabic on first run', async () => {
    await startApp(document.getElementById('app')!);
    expect(getLang()).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');
    expect(ctx?.progress.current).toBe('lang');
  });

  it('loads the embedder once and returns the same promise', async () => {
    await startApp(document.getElementById('app')!);
    const a = ctx!.embedder();
    const b = ctx!.embedder();
    expect(a).toBe(b);
    await a;
    expect(ctx!.embedder()).toBe(a);
    expect(loadEmbedder).toHaveBeenCalledTimes(1);
  });

  it('shows the waking screen while the embedder loads', async () => {
    await startApp(document.getElementById('app')!);
    const p = ctx!.embedder();
    expect(document.querySelector('.waking')).not.toBeNull();
    await p;
    await Promise.resolve();
    expect(document.querySelector('.waking')).toBeNull();
  });
});
