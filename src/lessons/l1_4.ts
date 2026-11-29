import type { Screen } from '../app';
import type { Embedder } from '../ml/embedder';
import { evaluate, type EvaluationResult } from '../ml/evaluate';
import { KnnClassifier } from '../ml/knn';
import { renderNoor } from '../noor/noor';
import { t } from '../i18n';
import { nextLesson } from '../state';
import { testHooks } from '../testHooks';
import { mountCameraView, type CameraView } from '../ui/cameraView';
import { canContinue, createCaptureButton, CAPTURE_INTERVAL_MS, TRAIN_MAX, TRAIN_MIN } from '../ui/capture';
import {
  CAUSES, FALLBACK_FRAMES, LIVE_FRAMES, fallbackLabel, isCorrectCause, needsFallback, pickWeakClass, sabotage,
} from './detective';
import { hasNoorToTest } from './l1_2';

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

/** Runs `fn` on the first tap only, so a double tap never skips a step. */
function onceClick(b: HTMLButtonElement, fn: () => void): void {
  b.addEventListener('click', () => {
    if (b.disabled) return;
    b.disabled = true;
    fn();
  });
}

type Capture = {
  text: string;
  thumbs: string;
  next: string;
  min: number;
  max: number;
  onFrame(vec: Float32Array): void;
  onNext(): void;
};

/**
 * Lesson 1.4: Noor forgets most pictures of one thing, the child sees it fail,
 * finds the cause (too few pictures), adds varied pictures and sees it improve.
 * All of this happens on a copy; `ctx.clf` changes only when the child finishes.
 */
export const lesson14: Screen = (root, ctx) => {
  let disposed = false;
  let view: CameraView | null = null;
  let activeCapture: HTMLButtonElement | null = null;

  // Start waking Noor now; if it fails the shell offers a retry that reopens this screen.
  const embedderP: Promise<Embedder | null> = ctx.embedder().catch(() => null);

  const noor = document.createElement('div');
  noor.className = 'noor-slot';
  const camera = document.createElement('div');
  camera.className = 'l14-camera';
  const controls = document.createElement('div');
  controls.className = 'l14-controls';
  root.replaceChildren(noor, camera, controls);

  const names = [...ctx.progress.classNames];
  let clf = new KnnClassifier();
  let weak = '';
  let lookAlike: string | null = null;
  let before: EvaluationResult | null = null;

  // Flipping mid-hold must not keep feeding frames from the old camera.
  camera.addEventListener(
    'click',
    (e) => {
      if ((e.target as Element).closest('.camera-flip')) activeCapture?.dispatchEvent(new Event('pointercancel'));
    },
    true,
  );

  const releaseCapture = () => {
    activeCapture?.dispatchEvent(new Event('pointercancel'));
    activeCapture = null;
  };
  const stopCamera = () => {
    releaseCapture();
    view?.stop();
    view = null;
    camera.replaceChildren();
  };

  function showNeedTeaching(): void {
    renderNoor(noor, 'curious', t('l14.needTeaching'));
    const go = button('primary-button', t('l14.goTeach'));
    onceClick(go, () => ctx.go('1.1'));
    controls.replaceChildren(go);
  }

  /** A finished 1.4: carry on, or be the detective again. */
  function showWelcomeBack(): void {
    renderNoor(noor, 'happy', t('l14.welcomeBack'));
    const next = nextLesson('1.4');
    const cont = button('primary-button', t('l14.continue'));
    onceClick(cont, () => {
      if (next) ctx.go(next);
    });
    const again = button('secondary-button', t('l14.again'));
    onceClick(again, showForgot);
    controls.replaceChildren(cont, again);
  }

  /** Step 1: Noor forgets most pictures of the thing it has the most of. */
  function showForgot(): void {
    clf = KnnClassifier.fromJSON(ctx.clf.toJSON());
    weak = pickWeakClass(names, clf);
    lookAlike = null;
    before = null;
    const forgot = sabotage(clf, weak).length;
    ctx.log('l14.forgot', `${weak}:${forgot}`);
    renderNoor(noor, 'surprised', t('l14.forgot', { name: weak, n: forgot }));
    const go = button('primary-button', t('l14.startTest'));
    onceClick(go, () => void showTest());
    controls.replaceChildren(go);
  }

  async function showCapture(c: Capture): Promise<void> {
    controls.replaceChildren();
    const embedder = await embedderP;
    if (disposed || !embedder) return;
    view ??= mountCameraView(camera);
    const { video, ready } = view;
    renderNoor(noor, 'curious', c.text);

    const strip = document.createElement('div');
    strip.className = 'l14-thumbs';
    strip.setAttribute('aria-label', c.thumbs);
    const next = button('primary-button l14-next', c.next);
    next.disabled = true;

    const capture = createCaptureButton({
      video,
      embedder,
      min: c.min,
      max: c.max,
      intervalMs: CAPTURE_INTERVAL_MS,
      onFrame(vec, thumb) {
        c.onFrame(vec);
        if (!thumb) return;
        const img = document.createElement('img');
        img.src = thumb;
        img.alt = '';
        strip.prepend(img);
      },
      onCount(n) {
        next.disabled = !canContinue(n, c.min);
      },
    });
    capture.disabled = true;
    void ready.then((flowing) => (capture.disabled = !flowing));
    activeCapture = capture;

    onceClick(next, () => {
      releaseCapture();
      c.onNext();
    });
    controls.replaceChildren(capture, strip, next);
  }

  /** Steps 2 and 5: 10 live frames of the weak thing. They are only answered, never learned. */
  function showTest(): Promise<void> {
    const tests: { label: string; vec: Float32Array }[] = [];
    return showCapture({
      text: t('l14.testMe', { name: weak, n: LIVE_FRAMES }),
      thumbs: t('l14.thumbs', { name: weak }),
      next: t('l14.check'),
      min: LIVE_FRAMES,
      max: LIVE_FRAMES,
      onFrame: (vec) => tests.push({ label: weak, vec }),
      onNext: () => {
        const r = evaluate(clf, tests);
        ctx.log('l14.test', `${before ? 'after' : 'before'}:${r.correct}/${r.total}`);
        if (before) showAfter(before, r);
        else afterFirstTest(r);
      },
    });
  }

  function afterFirstTest(r: EvaluationResult): void {
    const fallback = needsFallback(r) || testHooks()?.forceFallback === true;
    if (!lookAlike && fallback) showFallbackIntro();
    else {
      before = r;
      showCauses(r);
    }
  }

  /** Step 3: Noor did too well, so the child adds a look-alike with only 3 pictures. */
  function showFallbackIntro(): void {
    stopCamera();
    renderNoor(noor, 'surprised', t('l14.fallbackIntro', { name: weak }));
    const go = button('primary-button', t('l14.fallbackGo'));
    onceClick(go, () => {
      const label = fallbackLabel(t('l14.fallbackName', { name: weak }), clf.labels());
      lookAlike = label;
      void showCapture({
        text: t('l14.fallbackShow', { name: weak, n: FALLBACK_FRAMES }),
        thumbs: t('l14.fallbackThumbs', { name: weak }),
        next: t('l14.fallbackNext'),
        min: FALLBACK_FRAMES,
        max: FALLBACK_FRAMES,
        onFrame: (vec) => clf.addExample(label, vec),
        onNext: () => void showTest(),
      });
    });
    controls.replaceChildren(go);
  }

  /** How many pictures Noor has of each thing: the clue that points at the cause. */
  function countsList(): HTMLUListElement {
    const list = document.createElement('ul');
    list.className = 'l14-counts';
    for (const name of names) {
      const li = document.createElement('li');
      li.textContent = t('l14.count', { name, n: clf.count(name) });
      if (name === weak) li.className = 'l14-count-weak';
      list.append(li);
    }
    return list;
  }

  /** Step 4: graded cause cards. A wrong card gets a kind clue; the right one gets praise. */
  function showCauses(r: EvaluationResult): void {
    stopCamera();
    const ask = needsFallback(r) ? 'l14.mostlyRight' : 'l14.mistakes';
    renderNoor(noor, 'confused', t(ask, { correct: r.correct, total: r.total }));
    const cards = document.createElement('div');
    cards.className = 'l14-cards';
    const clue = document.createElement('div');
    clue.className = 'l14-clue';
    const buttons = CAUSES.map((cause) => {
      const b = button('secondary-button l14-card', t(`l14.cause.${cause}`));
      b.addEventListener('click', () => {
        if (b.disabled) return;
        ctx.log('l14.cause', cause);
        if (isCorrectCause(cause)) {
          buttons.forEach((x) => (x.disabled = true));
          showRightCause();
          return;
        }
        b.disabled = true;
        renderNoor(noor, 'curious', t('l14.notQuite'));
        clue.replaceChildren(countsList());
      });
      return b;
    });
    cards.append(...buttons);
    controls.replaceChildren(para('l14-hint', t('l14.pickCard')), cards, clue);
  }

  function showRightCause(): void {
    renderNoor(noor, 'proud', t('l14.rightCause', { name: weak }));
    const fix = button('primary-button', t('l14.toFix'));
    onceClick(fix, () => void showFix());
    controls.replaceChildren(countsList(), fix);
  }

  /** Step 5: varied new pictures of the weak thing, which Noor does learn from. */
  function showFix(): Promise<void> {
    return showCapture({
      text: t('l14.fixIntro', { name: weak }),
      thumbs: t('l14.fixThumbs', { name: weak }),
      next: t('l14.retest'),
      min: TRAIN_MIN,
      max: TRAIN_MAX,
      onFrame: (vec) => clf.addExample(weak, vec),
      onNext: () => void showTest(),
    });
  }

  function showAfter(b: EvaluationResult, a: EvaluationResult): void {
    stopCamera();
    const better = a.correct > b.correct;
    renderNoor(noor, better ? 'proud' : 'happy', t(better ? 'l14.discover' : 'l14.discoverSame'));
    const score = para('l14-score', t('l14.beforeAfter', { before: b.correct, after: a.correct, total: a.total }));
    const finish = button('primary-button', t('l14.finish'));
    finish.addEventListener('click', async () => {
      if (finish.disabled) return;
      finish.disabled = true;
      // The look-alike only helped Noor make a mistake; the 3 things the child named stay.
      if (lookAlike) clf.removeLabel(lookAlike);
      ctx.clf = clf;
      ctx.progress.lessonDone['1.4'] = true;
      try {
        await ctx.save();
      } catch {
        // What Noor learned is still in memory; the next save will try again.
        ctx.log('error', 'l14.save');
      }
      const next = nextLesson('1.4');
      if (!disposed && next) ctx.go(next);
    });
    controls.replaceChildren(score, para('l14-hint', t('l14.lesson')), finish);
  }

  if (!hasNoorToTest(names, ctx.clf)) showNeedTeaching();
  else if (ctx.progress.lessonDone['1.4']) showWelcomeBack();
  else showForgot();

  return () => {
    disposed = true;
    stopCamera();
  };
};
