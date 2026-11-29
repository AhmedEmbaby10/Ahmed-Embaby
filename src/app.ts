import { setLang, t, type Lang } from './i18n';
import { KnnClassifier } from './ml/knn';
import type { Embedder } from './ml/embedder';
import { renderNoor } from './noor/noor';
import {
  loadModel, loadProgress, logEvent, resetAll, saveModel, saveProgress,
  type Progress, type ScreenId,
} from './storage';
import { EVENT_SCREEN, EVENT_START, backTarget, newProgress } from './state';
import { renderSettings } from './screens/settings';
import { testHooks } from './testHooks';

export type AppCtx = {
  progress: Progress;
  clf: KnnClassifier;
  embedder(): Promise<Embedder>;
  go(id: ScreenId): void;
  save(): Promise<void>;
  log(e: string, d?: string): void;
};

/** Renders into `root`; may return a cleanup that runs before the next screen. */
export type Screen = (root: HTMLElement, ctx: AppCtx) => void | (() => void);

const DEFAULT_LANG: Lang = 'ar';
const screens = new Map<ScreenId, Screen>();

/** Registers (or replaces) the screen shown for `id`. */
export function registerScreen(id: ScreenId, s: Screen): void {
  screens.set(id, s);
}

/** Screens a reload may resume at. The observer summary is for adults and is never resumed. */
const resumable = (id: ScreenId) => id !== 'observer';

const ICON_BACK = `<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" focusable="false"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ICON_GEAR = `<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;

function iconButton(cls: string, label: string, icon: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `icon-button ${cls}`;
  b.setAttribute('aria-label', label);
  b.innerHTML = icon;
  b.addEventListener('click', onClick);
  return b;
}

export async function startApp(root: HTMLElement): Promise<void> {
  const saved = await loadProgress();
  const savedModel = saved ? await loadModel() : null;
  setLang(saved?.lang ?? DEFAULT_LANG);

  const header = document.createElement('header');
  header.className = 'app-header';
  const main = document.createElement('main');
  main.className = 'app-main';
  const overlay = document.createElement('div');
  overlay.className = 'app-overlay';
  root.replaceChildren(header, main, overlay);

  let shown: ScreenId = 'lang';
  let cleanup: (() => void) | void;
  let embedderPromise: Promise<Embedder> | null = null;
  let closeSettings: (() => void) | null = null;

  const ctx: AppCtx = {
    progress: saved ?? newProgress(DEFAULT_LANG),
    clf: savedModel ? KnnClassifier.fromJSON(savedModel) : new KnnClassifier(),
    embedder,
    go(id) {
      if (resumable(id)) {
        ctx.progress.current = id;
        void saveProgress(ctx.progress);
      }
      show(id);
    },
    async save() {
      await Promise.all([saveProgress(ctx.progress), saveModel(ctx.clf.toJSON())]);
    },
    log(e, d) {
      void logEvent(e, d);
    },
  };

  function renderHeader(): void {
    header.replaceChildren();
    if (shown === 'lang' || shown === 'observer') return;
    const back = backTarget(ctx.progress);
    if (back) header.append(iconButton('back-button', t('header.back'), ICON_BACK, () => ctx.go(back)));
    header.append(iconButton('settings-button', t('header.settings'), ICON_GEAR, openSettings));
  }

  function show(id: ScreenId): void {
    if (cleanup) cleanup();
    cleanup = undefined;
    shown = id;
    if (id !== 'lang') ctx.log(EVENT_SCREEN, id);
    renderHeader();
    main.replaceChildren();
    main.dataset.screen = id;
    const screen = screens.get(id);
    if (screen) cleanup = screen(main, ctx);
  }

  function openSettings(): void {
    const panel = document.createElement('div');
    panel.className = 'settings-host';
    overlay.append(panel);
    closeSettings = () => {
      panel.remove();
      closeSettings = null;
    };
    renderSettings(panel, {
      onLang(lang) {
        setLang(lang);
        ctx.progress.lang = lang;
        void saveProgress(ctx.progress);
        // Redraw everything behind the panel in the new language.
        show(shown);
      },
      onObserver() {
        closeSettings?.();
        ctx.go('observer');
      },
      async onStartOver() {
        await resetAll();
        closeSettings?.();
        ctx.progress = newProgress(ctx.progress.lang);
        ctx.clf = new KnnClassifier();
        show('lang');
      },
      onClose: () => closeSettings?.(),
    });
  }

  function embedder(): Promise<Embedder> {
    if (embedderPromise) return embedderPromise;
    const stub = testHooks()?.embedder;
    if (stub) return (embedderPromise = Promise.resolve(stub));
    const waking = document.createElement('div');
    waking.className = 'waking';
    renderNoor(waking, 'thinking', t('app.waking'));
    overlay.append(waking);
    // TF.js is split out of the first bundle so the language screen paints quickly.
    const p = import('./ml/embedder').then((m) => m.loadEmbedder());
    embedderPromise = p;
    p.then(
      () => waking.remove(),
      () => {
        // Let a later call try again, and offer that call to the child.
        embedderPromise = null;
        renderNoor(waking, 'confused', t('app.wakeFailed'));
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.className = 'primary-button';
        retry.textContent = t('app.retry');
        retry.addEventListener('click', () => {
          waking.remove();
          show(shown);
        });
        waking.append(retry);
      },
    );
    return p;
  }

  if (saved) ctx.log(EVENT_START);
  const first = saved && screens.has(saved.current) && resumable(saved.current) ? saved.current : 'lang';
  show(first);
}
