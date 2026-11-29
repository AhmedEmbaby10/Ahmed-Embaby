// Test-only page entry (built only when E2E=1, see vite.config.ts).
import { loadEmbedder } from '../../src/ml/embedder';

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

declare global {
  interface Window {
    __noorFixture: { embedColors: typeof embedColors };
  }
}

window.__noorFixture = { embedColors };
