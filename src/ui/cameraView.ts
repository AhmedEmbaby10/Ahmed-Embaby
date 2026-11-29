import { renderCameraError, startCamera } from '../camera';
import { t } from '../i18n';

export type Facing = 'environment' | 'user';

export type CameraView = {
  video: HTMLVideoElement;
  /** True once frames are flowing (after any retries); false if stopped before that. */
  ready: Promise<boolean>;
  /** Releases the camera. The screen's cleanup must call this. */
  stop(): void;
};

const HAVE_CURRENT_DATA = 2;

/**
 * The camera picture shared by every lesson: a live video with a flip button.
 * If the camera cannot open, Noor explains kindly and offers to try again.
 */
export function mountCameraView(root: HTMLElement, facing: Facing = 'environment'): CameraView {
  const box = document.createElement('div');
  box.className = 'camera-view';

  const video = document.createElement('video');
  video.className = 'camera-video';
  video.muted = true;
  video.setAttribute('muted', '');
  video.setAttribute('playsinline', '');
  video.autoplay = true;

  const flip = document.createElement('button');
  flip.type = 'button';
  flip.className = 'camera-flip';
  flip.textContent = t('camera.flip');
  flip.addEventListener('click', () => {
    void open(facing === 'environment' ? 'user' : 'environment');
  });

  root.append(box);

  let release: (() => void) | null = null;
  let attempt = 0; // a newer open() or stop() makes older camera results stale
  let stopped = false;
  let settle!: (flowing: boolean) => void;
  const ready = new Promise<boolean>((resolve) => (settle = resolve));

  const onFrames = () => {
    if (!stopped && release) settle(true);
  };
  video.addEventListener('loadeddata', onFrames);

  const releaseStream = () => {
    release?.();
    release = null;
  };

  async function open(next: Facing): Promise<void> {
    releaseStream();
    facing = next;
    const mine = ++attempt;
    box.replaceChildren(video, flip);
    const result = await startCamera(video, facing);
    if (mine !== attempt) {
      if (result.ok) result.stop();
      return;
    }
    if (!result.ok) {
      renderCameraError(box, result.reason, () => void open(facing));
      return;
    }
    release = result.stop;
    if (video.readyState >= HAVE_CURRENT_DATA) onFrames();
  }

  void open(facing);

  return {
    video,
    ready,
    stop() {
      stopped = true;
      attempt++;
      releaseStream();
      video.removeEventListener('loadeddata', onFrames);
      settle(false);
    },
  };
}
