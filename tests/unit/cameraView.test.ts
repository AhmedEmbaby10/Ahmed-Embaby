// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach } from 'vitest';

const { startCamera } = vi.hoisted(() => ({ startCamera: vi.fn() }));
vi.mock('../../src/camera', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/camera')>()),
  startCamera,
}));

import { mountCameraView } from '../../src/ui/cameraView';
import { setLang, t } from '../../src/i18n';

type Call = string;
let calls: Call[];

/** A camera start that succeeds and records when its stream is stopped. */
function okStart(tag: string) {
  return async (_video: HTMLVideoElement, facing: string) => {
    calls.push(`start:${facing}:${tag}`);
    return { ok: true as const, stop: () => calls.push(`stop:${tag}`) };
  };
}

const flush = () => new Promise((r) => setTimeout(r, 0));
const framesFlow = (video: HTMLVideoElement) => video.dispatchEvent(new Event('loadeddata'));

beforeEach(() => {
  setLang('en');
  calls = [];
  startCamera.mockReset();
  document.body.innerHTML = '<div id="root"></div>';
});

const root = () => document.getElementById('root')!;

describe('mountCameraView', () => {
  it('renders a muted inline video and starts the rear camera', async () => {
    startCamera.mockImplementation(okStart('a'));
    const view = mountCameraView(root());
    expect(view.video.hasAttribute('playsinline')).toBe(true);
    expect(view.video.muted).toBe(true);
    expect(view.video.isConnected).toBe(true);
    await flush();
    expect(startCamera).toHaveBeenCalledWith(view.video, 'environment');
    expect(root().querySelector('button')?.textContent).toBe(t('camera.flip'));
  });

  it('ready resolves true once frames are flowing', async () => {
    startCamera.mockImplementation(okStart('a'));
    const view = mountCameraView(root());
    let ready: boolean | undefined;
    void view.ready.then((r) => (ready = r));
    await flush();
    expect(ready).toBeUndefined();
    framesFlow(view.video);
    await flush();
    expect(ready).toBe(true);
  });

  it('flip stops the current stream before starting the other camera', async () => {
    startCamera.mockImplementationOnce(okStart('a')).mockImplementation(okStart('b'));
    const view = mountCameraView(root());
    await flush();
    root().querySelector<HTMLButtonElement>('.camera-flip')!.click();
    await flush();
    expect(calls).toEqual(['start:environment:a', 'stop:a', 'start:user:b']);
    root().querySelector<HTMLButtonElement>('.camera-flip')!.click();
    await flush();
    expect(calls.slice(3)).toEqual(['stop:b', 'start:environment:b']);
    expect(view.video.isConnected).toBe(true);
  });

  it('shows Noor\'s camera error and retries after stopping', async () => {
    startCamera
      .mockImplementationOnce(async () => {
        calls.push('start:fail');
        return { ok: false, reason: 'denied' };
      })
      .mockImplementationOnce(okStart('b'));
    const view = mountCameraView(root());
    await flush();
    expect(root().textContent).toContain(t('camera.denied'));
    expect(view.video.isConnected).toBe(false);

    root().querySelector<HTMLButtonElement>('.camera-retry')!.click();
    await flush();
    expect(calls).toEqual(['start:fail', 'start:environment:b']);
    expect(view.video.isConnected).toBe(true);
    expect(root().textContent).not.toContain(t('camera.denied'));
    framesFlow(view.video);
    expect(await view.ready).toBe(true);
  });

  it('stop releases the stream, and ready resolves false if no frames came', async () => {
    startCamera.mockImplementation(okStart('a'));
    const view = mountCameraView(root());
    await flush();
    view.stop();
    expect(calls).toEqual(['start:environment:a', 'stop:a']);
    expect(await view.ready).toBe(false);
  });

  it('a camera that opens after stop is closed straight away', async () => {
    let finish!: () => void;
    startCamera.mockImplementation(
      (_v: HTMLVideoElement, facing: string) =>
        new Promise((resolve) => {
          finish = () => resolve({ ok: true, stop: () => calls.push(`stop:${facing}`) });
        }),
    );
    const view = mountCameraView(root());
    view.stop();
    finish();
    await flush();
    expect(calls).toEqual(['stop:environment']);
    expect(await view.ready).toBe(false);
  });
});
