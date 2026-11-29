import * as tf from '@tensorflow/tfjs';

export const EMBEDDING_SIZE = 1280;
const INPUT_SIZE = 224;
const DEFAULT_MODEL_URL = './models/mobilenet_v2_050/model.json';

export interface Embedder {
  embed(src: HTMLVideoElement | HTMLCanvasElement): Float32Array /* length 1280 */;
}

async function selectBackend(): Promise<void> {
  try {
    if (await tf.setBackend('webgl')) {
      await tf.ready();
      return;
    }
  } catch {
    // WebGL unavailable; fall through to CPU.
  }
  await tf.setBackend('cpu');
  await tf.ready();
}

/** Centre-crops to a square, resizes to 224x224 and scales pixels to [-1, 1]. */
function preprocess(pixels: tf.Tensor3D): tf.Tensor4D {
  const [h, w] = pixels.shape;
  const side = Math.min(h, w);
  const top = Math.floor((h - side) / 2);
  const left = Math.floor((w - side) / 2);
  const square = tf.slice(pixels, [top, left, 0], [side, side, 3]);
  const resized = tf.image.resizeBilinear(square, [INPUT_SIZE, INPUT_SIZE]);
  return resized.div(127.5).sub(1).expandDims(0) as tf.Tensor4D;
}

/** The model URL is resolved against the current page; the app shell sits beside `models/`. */
export async function loadEmbedder(modelUrl: string = DEFAULT_MODEL_URL): Promise<Embedder> {
  await selectBackend();
  const model = await tf.loadLayersModel(modelUrl);

  const embed = (src: HTMLVideoElement | HTMLCanvasElement): Float32Array =>
    tf.tidy(() => {
      const output = model.predict(preprocess(tf.browser.fromPixels(src))) as tf.Tensor;
      return output.dataSync() as Float32Array;
    });

  // Warm-up: compiles shaders so the first real capture is not slow.
  tf.tidy(() => {
    (model.predict(tf.zeros([1, INPUT_SIZE, INPUT_SIZE, 3])) as tf.Tensor).dataSync();
  });

  return { embed };
}
