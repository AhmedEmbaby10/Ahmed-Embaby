import type { Screen } from '../app';
import type { Embedder } from '../ml/embedder';
import type { KnnClassifier, Prediction } from '../ml/knn';
import { renderNoor } from '../noor/noor';
import { t } from '../i18n';
import { nextLesson } from '../state';
import { mountCameraView, type CameraView } from '../ui/cameraView';
import { renderConfidenceBars, toPercents } from '../ui/confidenceBars';
import { hasNoorToTest } from './l1_2';

/** The challenge: Noor's top confidence going below this many percent. */
export const DROP_BELOW_PERCENT = 60;
const LIVE_INTERVAL_MS = 300;
const HAVE_CURRENT_DATA = 2;

/** True when a prediction's top confidence is under the "make it drop" line. */
export function isDrop(p: Prediction, names: string[]): boolean {
  return Math.max(...toPercents(p.confidences, names)) < DROP_BELOW_PERCENT;
}

/** The percent Noor gave to `name` in a prediction, or null when there is no prediction yet. */
export function percentFor(p: Prediction | null, names: string[], name: string): number | null {
  const i = names.indexOf(name);
  if (!p || i < 0) return null;
  return toPercents(p.confidences, names)[i];
}

function button(cls: string, text: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.textContent = text;
  return b;
}

function para(cls: string, text = ''): HTMLParagraphElement {
  const p = document.createElement('p');
  p.className = cls;
  p.textContent = text;
  return p;
}

/**
 * Lesson 1.3: live confidence bars. The child makes Noor's confidence drop, then
 * shows it something it was never taught and sees it stay confident anyway.
 * `ctx.clf` is only read, never changed.
 */
export const lesson13: Screen = (root, ctx) => {
  let disposed = false;
  let view: CameraView | null = null;
  let liveTimer: ReturnType<typeof setTimeout> | undefined;
  // Latest live answer, read when the child taps a button.
  let latest: Prediction | null = null;
  let sawDrop = false;

  // Start waking Noor now; if it fails the shell offers a retry that reopens this screen.
  const embedderP: Promise<Embedder | null> = ctx.embedder().catch(() => null);

  const noor = document.createElement('div');
  noor.className = 'noor-slot';
  const camera = document.createElement('div');
  camera.className = 'l13-camera';
  const bars = document.createElement('div');
  bars.className = 'l13-bars';
  const controls = document.createElement('div');
  controls.className = 'l13-controls';
  root.replaceChildren(noor, camera, bars, controls);

  const names = [...ctx.progress.classNames];
  const clf: KnnClassifier = ctx.clf;

  const stopLive = () => clearTimeout(liveTimer);
  const stopCamera = () => {
    stopLive();
    view?.stop();
    view = null;
    camera.replaceChildren();
  };

  function showNeedTeaching(): void {
    bars.hidden = true;
    renderNoor(noor, 'curious', t('l13.needTeaching'));
    const go = button('primary-button', t('l13.goTeach'));
    go.addEventListener('click', () => ctx.go('1.1'));
    controls.replaceChildren(go);
  }

  /** A finished 1.3: carry on, or do it again. */
  function showWelcomeBack(): void {
    bars.hidden = true;
    renderNoor(noor, 'happy', t('l13.welcomeBack'));
    const next = nextLesson('1.3');
    const cont = button('primary-button', t('l13.continue'));
    cont.addEventListener('click', () => {
      if (next) ctx.go(next);
    });
    const again = button('secondary-button', t('l13.again'));
    again.addEventListener('click', () => void start());
    controls.replaceChildren(cont, again);
  }

  async function start(): Promise<void> {
    controls.replaceChildren();
    const embedder = await embedderP;
    if (disposed || !embedder) return;
    view ??= mountCameraView(camera);
    sawDrop = false;
    latest = null;
    bars.hidden = false;
    startLive(embedder, view.video);
    showDropChallenge();
  }

  /** Chained, not an interval: on a slow phone a late frame never queues up another. */
  function startLive(embedder: Embedder, video: HTMLVideoElement): void {
    stopLive();
    const tick = () => {
      if (disposed) return;
      liveTimer = setTimeout(tick, LIVE_INTERVAL_MS);
      if (video.readyState < HAVE_CURRENT_DATA) return;
      let p: Prediction;
      try {
        p = clf.predict(embedder.embed(video));
      } catch {
        return;
      }
      latest = p;
      if (isDrop(p, names)) sawDrop = true;
      renderConfidenceBars(bars, p, names);
    };
    tick();
  }

  function showDropChallenge(): void {
    // Frames seen while the camera warmed up do not count.
    sawDrop = false;
    renderNoor(noor, 'curious', t('l13.intro'));
    const done = button('primary-button l13-drop', t('l13.dropDone'));
    done.addEventListener('click', () => {
      if (done.disabled) return;
      done.disabled = true;
      ctx.log('l13.drop', sawDrop ? 'dropped' : 'not-seen');
      renderNoor(noor, sawDrop ? 'proud' : 'happy', t(sawDrop ? 'l13.dropYes' : 'l13.dropNo'));
      const next = button('primary-button l13-next', t('l13.toUnknown'));
      next.addEventListener('click', showUnknownChallenge, { once: true });
      controls.replaceChildren(next);
    });
    controls.replaceChildren(para('l13-hint', t('l13.dropTask')), done);
  }

  function showUnknownChallenge(): void {
    renderNoor(noor, 'curious', t('l13.unknownTask'));
    const row = document.createElement('div');
    row.className = 'l13-said';
    const buttons = names.map((name) => {
      const b = button('secondary-button l13-said-button', t('l13.noorSaid', { name }));
      b.addEventListener('click', () => {
        if (buttons.some((x) => x.disabled)) return;
        buttons.forEach((x) => (x.disabled = true));
        showDiscover(name);
      });
      return b;
    });
    row.append(...buttons);
    controls.replaceChildren(row);
  }

  function showDiscover(name: string): void {
    stopLive();
    const pct = percentFor(latest, names, name);
    ctx.log('l13.unknown', `${name}:${pct ?? 'none'}`);
    renderNoor(
      noor,
      'surprised',
      pct === null ? t('l13.unknownExplainNoPct', { name }) : t('l13.unknownExplain', { name, pct }),
    );
    const finish = button('primary-button', t('l13.finish'));
    finish.addEventListener('click', async () => {
      finish.disabled = true;
      ctx.progress.lessonDone['1.3'] = true;
      try {
        await ctx.save();
      } catch {
        ctx.log('error', 'l13.save');
      }
      const next = nextLesson('1.3');
      if (!disposed && next) ctx.go(next);
    });
    controls.replaceChildren(para('l13-hint', t('l13.discover')), finish);
  }

  if (!hasNoorToTest(names, clf)) showNeedTeaching();
  else if (ctx.progress.lessonDone['1.3']) showWelcomeBack();
  else void start();

  return () => {
    disposed = true;
    stopCamera();
  };
};
