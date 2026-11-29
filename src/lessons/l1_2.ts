import type { Screen } from '../app';
import type { Embedder } from '../ml/embedder';
import { evaluate } from '../ml/evaluate';
import type { KnnClassifier } from '../ml/knn';
import { renderNoor } from '../noor/noor';
import { t } from '../i18n';
import { nextLesson } from '../state';
import { mountCameraView, type CameraView } from '../ui/cameraView';
import { canContinue, createCaptureButton, CAPTURE_INTERVAL_MS } from '../ui/capture';

export const TEST_FRAMES = 5;

/** True when the model has examples for every thing the child named, so there is something to test. */
export function hasNoorToTest(classNames: string[], clf: KnnClassifier): boolean {
  return classNames.length > 0 && classNames.every((n) => clf.count(n) > 0);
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
 * Lesson 1.2: the child shows Noor new examples of each thing. These test
 * pictures are only answered, never learned from: `ctx.clf` is not touched.
 */
export const lesson12: Screen = (root, ctx) => {
  let disposed = false;
  let view: CameraView | null = null;
  let activeCapture: HTMLButtonElement | null = null;

  // Start waking Noor now; if it fails the shell offers a retry that reopens this screen.
  const embedderP: Promise<Embedder | null> = ctx.embedder().catch(() => null);

  const step = para('l12-step');
  const noor = document.createElement('div');
  noor.className = 'noor-slot';
  const camera = document.createElement('div');
  camera.className = 'l12-camera';
  const controls = document.createElement('div');
  controls.className = 'l12-controls';
  root.replaceChildren(step, noor, camera, controls);

  const names = [...ctx.progress.classNames];
  let tests: { label: string; vec: Float32Array }[] = [];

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
    view?.stop();
    view = null;
    camera.replaceChildren();
  };

  function showNeedTeaching(): void {
    step.hidden = true;
    renderNoor(noor, 'curious', t('l12.needTeaching'));
    const go = button('primary-button', t('l12.goTeach'));
    go.addEventListener('click', () => ctx.go('1.1'));
    controls.replaceChildren(go);
  }

  /** A finished 1.2: carry on, or run the test again. */
  function showWelcomeBack(): void {
    step.hidden = true;
    renderNoor(noor, 'happy', t('l12.welcomeBack'));
    const next = nextLesson('1.2');
    const cont = button('primary-button', t('l12.continue'));
    cont.addEventListener('click', () => {
      if (next) ctx.go(next);
    });
    const again = button('secondary-button', t('l12.testAgain'));
    again.addEventListener('click', () => void showCapture(0));
    controls.replaceChildren(cont, again);
  }

  async function showCapture(i: number): Promise<void> {
    controls.replaceChildren();
    if (i === 0) tests = [];
    const embedder = await embedderP;
    if (disposed || !embedder) return;
    view ??= mountCameraView(camera);
    const { video, ready } = view;
    const name = names[i];

    step.hidden = false;
    step.textContent = t('l12.step', { i: i + 1 });
    renderNoor(noor, 'curious', t('l12.showMe', { name }));

    const strip = document.createElement('div');
    strip.className = 'l12-thumbs';
    strip.setAttribute('aria-label', t('l12.thumbs', { name }));
    const last = i === names.length - 1;
    const next = button('primary-button l12-next', t(last ? 'l12.check' : 'l12.next'));
    next.disabled = true;

    const capture = createCaptureButton({
      video,
      embedder,
      min: TEST_FRAMES,
      max: TEST_FRAMES,
      intervalMs: CAPTURE_INTERVAL_MS,
      onFrame(vec, thumb) {
        // Kept only for this test; never added to ctx.clf.
        tests.push({ label: name, vec });
        if (!thumb) return;
        const img = document.createElement('img');
        img.src = thumb;
        img.alt = '';
        strip.prepend(img);
      },
      onCount(n) {
        next.disabled = !canContinue(n, TEST_FRAMES);
      },
    });
    capture.disabled = true;
    void ready.then((flowing) => (capture.disabled = !flowing));
    activeCapture = capture;

    next.addEventListener('click', () => {
      releaseCapture();
      if (last) void showResult();
      else void showCapture(i + 1);
    });
    controls.replaceChildren(capture, strip, next);
  }

  async function showResult(): Promise<void> {
    stopCamera();
    step.hidden = true;
    const r = evaluate(ctx.clf, tests);
    renderNoor(noor, r.correct === r.total ? 'proud' : 'happy', t('l12.result', { correct: r.correct, total: r.total }));
    ctx.log('l12.result', `${r.correct}/${r.total}`);

    const list = document.createElement('ul');
    list.className = 'l12-breakdown';
    for (const name of names) {
      const row = r.perLabel[name] ?? { correct: 0, total: 0 };
      const li = document.createElement('li');
      li.textContent = t('l12.breakdown', { name, correct: row.correct, total: row.total });
      list.append(li);
    }
    const finish = button('primary-button', t('l12.finish'));
    finish.addEventListener('click', async () => {
      finish.disabled = true;
      ctx.progress.lessonDone['1.2'] = true;
      try {
        await ctx.save();
      } catch {
        ctx.log('error', 'l12.save');
      }
      const next = nextLesson('1.2');
      if (!disposed && next) ctx.go(next);
    });
    const result = document.createElement('div');
    result.className = 'l12-result';
    result.append(list, para('l12-hint', t('l12.discover')));
    controls.replaceChildren(result, finish);
  }

  if (!hasNoorToTest(names, ctx.clf)) showNeedTeaching();
  else if (ctx.progress.lessonDone['1.2']) showWelcomeBack();
  else void showCapture(0);

  return () => {
    disposed = true;
    releaseCapture();
    stopCamera();
  };
};
