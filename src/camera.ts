import { t } from './i18n';

export type CameraFailure = 'denied' | 'unavailable';
export type CameraResult = { ok: true; stop(): void } | { ok: false; reason: CameraFailure };

export async function startCamera(
  video: HTMLVideoElement,
  facing: 'environment' | 'user',
): Promise<CameraResult> {
  const devices = navigator.mediaDevices;
  if (!devices || typeof devices.getUserMedia !== 'function') {
    return { ok: false, reason: 'unavailable' };
  }
  let stream: MediaStream;
  try {
    stream = await devices.getUserMedia({
      video: { facingMode: { ideal: facing }, width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false,
    });
  } catch (err) {
    const name = (err as { name?: string } | null)?.name;
    const denied = name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError';
    return { ok: false, reason: denied ? 'denied' : 'unavailable' };
  }
  video.srcObject = stream;
  video.muted = true;
  video.setAttribute('playsinline', '');
  try {
    await video.play();
  } catch {
    // Autoplay can reject while frames still arrive; the capture loop skips until ready.
  }
  return {
    ok: true,
    stop() {
      stream.getTracks().forEach((track) => track.stop());
      video.srcObject = null;
    },
  };
}

export function renderCameraError(
  root: HTMLElement,
  reason: CameraFailure,
  onRetry: () => void,
): void {
  root.replaceChildren();
  const wrap = document.createElement('div');
  wrap.className = 'camera-error';

  const slot = document.createElement('div');
  slot.className = 'noor-slot'; // Task 7 puts Noor here.

  const msg = document.createElement('p');
  msg.className = 'camera-error-text';
  msg.textContent = t(reason === 'denied' ? 'camera.denied' : 'camera.unavailable');

  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'camera-retry';
  retry.textContent = t('camera.retry');
  retry.addEventListener('click', onRetry);

  wrap.append(slot, msg, retry);
  root.append(wrap);
}
