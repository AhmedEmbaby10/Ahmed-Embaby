import type { Screen } from '../app';
import { getLang, t } from '../i18n';
import { KnnClassifier } from '../ml/knn';
import type { Embedder } from '../ml/embedder';
import { renderNoor } from '../noor/noor';
import { canSpeak, speak } from '../speech';
import { nextLesson } from '../state';
import { mountCameraView, type CameraView } from '../ui/cameraView';
import { canContinue, createCaptureButton, CAPTURE_INTERVAL_MS, TRAIN_MAX, TRAIN_MIN } from '../ui/capture';

export const CLASS_COUNT = 3;
export const NAME_MAX = 20;
const EAT_MS = 1000;
const LIVE_INTERVAL_MS = 300;
const SPEAK_GAP_MS = 2500;
const HAVE_CURRENT_DATA = 2;

export type NameCheck = { ok: true; names: string[] } | { ok: false; taken: number };

/**
 * Trims each name, cuts it to 20 characters and uses the default when it is empty.
 * Names must differ (ignoring case); `taken` is the first box that repeats an earlier one.
 */
export function resolveNames(raw: string[], defaults: string[]): NameCheck {
  const names = raw.map((r, i) => r.trim().slice(0, NAME_MAX).trim() || defaults[i]);
  const seen = new Set<string>();
  for (let i = 0; i < names.length; i++) {
    const key = names[i].toLocaleLowerCase();
    if (seen.has(key)) return { ok: false, taken: i };
    seen.add(key);
  }
  return { ok: true, names };
}

/** True when 1.1 was finished and the saved Noor still knows exactly the saved names. */
export function hasTrainedNoor(
  p: { lessonDone: Record<string, boolean>; classNames: string[] },
  clf: KnnClassifier,
): boolean {
  if (!p.lessonDone['1.1'] || p.classNames.length !== CLASS_COUNT) return false;
  const labels = clf.labels();
  return (
    labels.length === CLASS_COUNT &&
    p.classNames.every((n) => labels.includes(n) && clf.count(n) > 0)
  );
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
 * Lesson 1.1: the child names three things, feeds Noor pictures of each,
 * then watches Noor compare the camera picture with those pictures.
 */
export const lesson11: Screen = (root, ctx) => {
  let disposed = false;
  let view: CameraView | null = null;
  let liveTimer: ReturnType<typeof setTimeout> | undefined;
  let eatTimer: ReturnType<typeof setTimeout> | undefined;
  let activeCapture: HTMLButtonElement | null = null;

  // Start waking Noor now; if it fails the shell offers a retry that reopens this screen.
  const embedderP: Promise<Embedder | null> = ctx.embedder().catch(() => null);

  const step = para('l11-step');
  const noor = document.createElement('div');
  noor.className = 'noor-slot';
  const camera = document.createElement('div');
  camera.className = 'l11-camera';
  const controls = document.createElement('div');
  controls.className = 'l11-controls';
  root.replaceChildren(step, noor, camera, controls);

  // Committed to ctx only when the child finishes, so leaving halfway keeps the old Noor.
  let clf = new KnnClassifier();
  const thumbs: string[] = [];
  let names: string[] = [];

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

  /** A finished 1.1: keep the Noor the child already taught, or teach it again. */
  function showWelcomeBack(): void {
    step.hidden = true;
    renderNoor(noor, 'happy', t('l11.welcomeBack'));
    const keep = button('primary-button', t('l11.keepNoor'));
    keep.addEventListener('click', () => {
      clf = ctx.clf;
      names = [...ctx.progress.classNames];
      void startLive();
    });
    const again = button('secondary-button', t('l11.teachAgain'));
    again.addEventListener('click', showNames);
    controls.replaceChildren(keep, again);
  }

  async function startLive(): Promise<void> {
    controls.replaceChildren();
    const embedder = await embedderP;
    if (disposed || !embedder) return;
    view ??= mountCameraView(camera);
    showLive(embedder);
  }

  function showNames(): void {
    step.hidden = true;
    renderNoor(noor, 'curious', t('l11.nameIntro'));
    const form = document.createElement('form');
    form.className = 'l11-names';
    form.noValidate = true;
    const saved = ctx.progress.classNames.length === CLASS_COUNT ? ctx.progress.classNames : [];
    const defaults: string[] = [];
    const inputs: HTMLInputElement[] = [];
    for (let i = 0; i < CLASS_COUNT; i++) {
      const n = i + 1;
      defaults.push(t(`l11.default${n}`));
      const label = document.createElement('label');
      label.className = 'l11-name';
      const caption = document.createElement('span');
      caption.textContent = t('l11.nameLabel', { n });
      const input = document.createElement('input');
      input.type = 'text';
      input.maxLength = NAME_MAX;
      input.placeholder = defaults[i];
      input.value = saved[i] ?? '';
      input.autocomplete = 'off';
      input.addEventListener('input', () => input.removeAttribute('aria-invalid'));
      label.append(caption, input);
      inputs.push(input);
      form.append(label);
    }
    const go = button('primary-button', t('l11.namesGo'));
    go.type = 'submit';
    form.append(para('l11-hint', t('l11.nameHint')), go);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const check = resolveNames(inputs.map((i) => i.value), defaults);
      if (!check.ok) {
        renderNoor(noor, 'confused', t('l11.nameTaken'));
        inputs[check.taken].setAttribute('aria-invalid', 'true');
        inputs[check.taken].focus();
        return;
      }
      names = check.names;
      void showCapture(0);
    });
    controls.replaceChildren(form);
  }

  async function showCapture(i: number): Promise<void> {
    controls.replaceChildren();
    const embedder = await embedderP;
    if (disposed || !embedder) return;
    view ??= mountCameraView(camera);
    const { video, ready } = view;
    const name = names[i];

    step.hidden = false;
    step.textContent = t('l11.step', { i: i + 1 });
    renderNoor(noor, 'curious', t('l11.showMe', { name }));

    const strip = document.createElement('div');
    strip.className = 'l11-thumbs';
    strip.setAttribute('aria-label', t('l11.thumbs', { name }));
    const next = button('primary-button l11-next', t(i < CLASS_COUNT - 1 ? 'l11.next' : 'l11.train'));
    next.disabled = true;

    const capture = createCaptureButton({
      video,
      embedder,
      min: TRAIN_MIN,
      max: TRAIN_MAX,
      intervalMs: CAPTURE_INTERVAL_MS,
      onFrame(vec, thumb) {
        clf.addExample(name, vec);
        if (!thumb) return;
        thumbs.push(thumb);
        const img = document.createElement('img');
        img.src = thumb;
        img.alt = '';
        strip.prepend(img);
      },
      onCount(n) {
        next.disabled = !canContinue(n);
      },
    });
    capture.disabled = true;
    void ready.then((flowing) => (capture.disabled = !flowing));
    activeCapture = capture;

    next.addEventListener('click', () => {
      releaseCapture();
      if (i < CLASS_COUNT - 1) void showCapture(i + 1);
      else train(embedder);
    });
    controls.replaceChildren(capture, strip, next);
  }

  function train(embedder: Embedder): void {
    // The pictures' numbers were added while capturing; this is Noor's "meal".
    step.hidden = true;
    camera.hidden = true;
    renderNoor(noor, 'thinking', t('l11.eating'));
    const plate = document.createElement('div');
    plate.className = 'l11-eat';
    plate.setAttribute('aria-hidden', 'true');
    thumbs.slice(-12).forEach((src, k) => {
      const img = document.createElement('img');
      img.src = src;
      img.alt = '';
      img.style.animationDelay = `${k * 50}ms`;
      plate.append(img);
    });
    controls.replaceChildren(plate);
    eatTimer = setTimeout(() => showLive(embedder), EAT_MS);
  }

  function showLive(embedder: Embedder): void {
    if (disposed || !view) return;
    camera.hidden = false;
    renderNoor(noor, 'curious');
    const label = para('l11-live-label');
    label.setAttribute('aria-live', 'polite');
    const done = button('primary-button', t('l11.liveDone'));
    done.addEventListener('click', showDiscover);
    controls.replaceChildren(para('l11-hint', t('l11.liveIntro')), label, done);

    const video = view.video;
    let shown = '';
    let candidate = '';
    let lastSpoke = 0;
    const tick = () => {
      if (disposed) return;
      // Chained, not an interval: on a slow phone a late frame never queues up another.
      liveTimer = setTimeout(tick, LIVE_INTERVAL_MS);
      if (video.readyState < HAVE_CURRENT_DATA) return;
      let top: string;
      try {
        top = clf.predict(embedder.embed(video)).label;
      } catch {
        return;
      }
      // The first answer shows at once; changing it needs two frames in a row, so it does not flicker.
      const steady = top === candidate;
      candidate = top;
      if (top === shown || (shown && !steady)) return;
      shown = top;
      label.textContent = top;
      const line = t('l11.liveSays', { name: top });
      renderNoor(noor, 'happy', line);
      const now = Date.now();
      if (canSpeak(getLang()) && now - lastSpoke > SPEAK_GAP_MS) {
        lastSpoke = now;
        speak(line, getLang());
      }
    };
    tick();
  }

  function showDiscover(): void {
    clearTimeout(liveTimer);
    stopCamera();
    renderNoor(noor, 'proud', t('l11.discover'));
    const finish = button('primary-button', t('l11.finish'));
    finish.addEventListener('click', async () => {
      finish.disabled = true;
      ctx.clf = clf;
      ctx.progress.classNames = [...names];
      ctx.progress.lessonDone['1.1'] = true;
      try {
        await ctx.save();
      } catch {
        // What Noor learned is still in memory; the next save will try again.
        ctx.log('error', 'l11.save');
      }
      const next = nextLesson('1.1');
      if (!disposed && next) ctx.go(next);
    });
    controls.replaceChildren(finish);
  }

  if (hasTrainedNoor(ctx.progress, ctx.clf)) showWelcomeBack();
  else showNames();

  return () => {
    disposed = true;
    clearTimeout(liveTimer);
    clearTimeout(eatTimer);
    releaseCapture();
    stopCamera();
  };
};
