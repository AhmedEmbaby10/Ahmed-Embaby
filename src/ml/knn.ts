export type Prediction = { label: string; confidences: Record<string, number> };
export type SerializedKnn = { examples: Record<string, number[][]> };

const MAX_K = 10;

function normalise(vec: Float32Array): Float32Array {
  let sq = 0;
  for (let i = 0; i < vec.length; i++) sq += vec[i] * vec[i];
  const norm = Math.sqrt(sq);
  const out = new Float32Array(vec.length);
  if (norm === 0) return out;
  for (let i = 0; i < vec.length; i++) out[i] = vec[i] / norm;
  return out;
}

function dot(a: Float32Array, b: Float32Array): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

export class KnnClassifier {
  private examples = new Map<string, Float32Array[]>();

  addExample(label: string, vec: Float32Array): void {
    const list = this.examples.get(label) ?? [];
    list.push(normalise(vec));
    this.examples.set(label, list);
  }

  count(label: string): number {
    return this.examples.get(label)?.length ?? 0;
  }

  labels(): string[] {
    return [...this.examples.keys()];
  }

  /** Keeps the first n examples of a label. */
  keepOnly(label: string, n: number): void {
    const list = this.examples.get(label);
    if (list) this.examples.set(label, list.slice(0, Math.max(0, n)));
  }

  /** Forgets a label and all its examples. */
  removeLabel(label: string): void {
    this.examples.delete(label);
  }

  clear(): void {
    this.examples.clear();
  }

  predict(vec: Float32Array, k: number = MAX_K): Prediction {
    const scored: { label: string; sim: number }[] = [];
    const q = normalise(vec);
    for (const [label, list] of this.examples) {
      for (const ex of list) scored.push({ label, sim: dot(q, ex) });
    }
    if (scored.length === 0) throw new Error('KnnClassifier: no examples to predict from');
    scored.sort((a, b) => b.sim - a.sim);
    const kk = Math.max(1, Math.min(k, MAX_K, scored.length));
    const top = scored.slice(0, kk);

    const confidences: Record<string, number> = {};
    for (const label of this.examples.keys()) confidences[label] = 0;
    for (const { label } of top) confidences[label] += 1 / kk;

    // Highest vote wins; ties go to the label with the nearest neighbour (top is sorted).
    let best = top[0].label;
    for (const { label } of top) {
      if (confidences[label] > confidences[best]) best = label;
    }
    return { label: best, confidences };
  }

  toJSON(): SerializedKnn {
    const examples: Record<string, number[][]> = {};
    for (const [label, list] of this.examples) {
      examples[label] = list.map((v) => Array.from(v));
    }
    return { examples };
  }

  static fromJSON(s: SerializedKnn): KnnClassifier {
    const clf = new KnnClassifier();
    for (const [label, list] of Object.entries(s.examples)) {
      for (const v of list) clf.addExample(label, new Float32Array(v));
    }
    return clf;
  }
}
