import type { Embedder } from '../ml/embedder';
import { t } from '../i18n';

export const TRAIN_MIN = 15;
export const TRAIN_MAX = 30;
export const CAPTURE_INTERVAL_MS = 150;

const THUMB_SIZE = 64;

export function canContinue(count: number, min = TRAIN_MIN): boolean {
  return count >= min;
}

export interface CaptureOptions {
  video: HTMLVideoElement;
  embedder: Embedder;
  min: number;
  max: number;
  intervalMs: number;
  onFrame(vec: Float32Array, thumb: string): void;
  onCount(n: number): void;
}

// Small in-memory data URL for on-screen display only; never stored or sent.
function makeThumb(video: HTMLVideoElement): string {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = THUMB_SIZE;
    canvas.height = THUMB_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    const w = video.videoWidth || THUMB_SIZE;
    const h = video.videoHeight || THUMB_SIZE;
    const side = Math.min(w, h);
    ctx.drawImage(video, (w - side) / 2, (h - side) / 2, side, side, 0, 0, THUMB_SIZE, THUMB_SIZE);
    return canvas.toDataURL('image/jpeg', 0.6);
  } catch {
    return '';
  }
}

export function createCaptureButton(opts: CaptureOptions): HTMLButtonElement {
  const { video, embedder, min, max, intervalMs, onFrame, onCount } = opts;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'capture-button';
  button.style.touchAction = 'none';
  button.style.userSelect = 'none';

  let count = 0;
  let timer: ReturnType<typeof setInterval> | undefined;

  const refreshLabel = () => {
    button.textContent =
      count === 0
        ? t('capture.hold')
        : count < min
          ? `${t('capture.count', { n: count })} ${t('capture.needMore', { min })}`
          : t('capture.count', { n: count });
  };

  const stop = () => {
    if (timer !== undefined) {
      clearInterval(timer);
      timer = undefined;
    }
    refreshLabel();
  };

  const grab = () => {
    if (count >= max) {
      stop();
      return;
    }
    if (video.readyState < 2) return; // no frames yet; skip rather than crash
    let vec: Float32Array;
    try {
      vec = embedder.embed(video);
    } catch {
      return;
    }
    count += 1;
    onFrame(vec, makeThumb(video));
    onCount(count);
    refreshLabel();
    if (count >= max) stop();
  };

  const start = (e: Event) => {
    e.preventDefault();
    if (timer !== undefined || count >= max) return;
    grab();
    if (count < max) timer = setInterval(grab, intervalMs);
  };

  button.addEventListener('pointerdown', start);
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) {
    button.addEventListener(type, stop);
  }
  button.addEventListener('contextmenu', (e) => e.preventDefault());

  refreshLabel();
  return button;
}
