// Test-only page entry (built only when E2E=1, see vite.config.ts).
import { loadEmbedder, type Embedder } from '../../src/ml/embedder';
import { setLang } from '../../src/i18n';
import { startCamera, renderCameraError } from '../../src/camera';
import { createCaptureButton, TRAIN_MAX, CAPTURE_INTERVAL_MS } from '../../src/ui/capture';

// The fixture is served from /tests/e2e/, so the model sits two levels up.
const MODEL_URL = '../../models/mobilenet_v2_050/model.json';

function solidCanvas(color: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 240;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

async function embedColors(): Promise<{ red1: number[]; red2: number[]; blue: number[] }> {
  const embedder = await loadEmbedder(MODEL_URL);
  const red = solidCanvas('#ff0000');
  return {
    red1: Array.from(embedder.embed(red)),
    red2: Array.from(embedder.embed(solidCanvas('#ff0000'))),
    blue: Array.from(embedder.embed(solidCanvas('#0000ff'))),
  };
}

// Mounts the camera and capture UI. A stub embedder keeps the test off the real model.
async function mountCapture(): Promise<void> {
  setLang('en');
  const root = document.createElement('div');
  root.id = 'camera-root';
  document.body.append(root);
  const start = async () => {
    root.replaceChildren();
    const video = document.createElement('video');
    root.append(video);
    const result = await startCamera(video, 'environment');
    if (!result.ok) {
      renderCameraError(root, result.reason, () => void start());
      return;
    }
    const embedder: Embedder = { embed: () => new Float32Array(1280) };
    const counter = document.createElement('output');
    counter.id = 'frame-count';
    counter.textContent = '0';
    const button = createCaptureButton({
      video,
      embedder,
      min: 15,
      max: TRAIN_MAX,
      intervalMs: CAPTURE_INTERVAL_MS,
      onFrame: () => {},
      onCount: (n) => (counter.textContent = String(n)),
    });
    root.append(button, counter);
  };
  await start();
}

declare global {
  interface Window {
    __noorFixture: { embedColors: typeof embedColors; mountCapture: typeof mountCapture };
  }
}

window.__noorFixture = { embedColors, mountCapture };
