import { describe, it, expect } from 'vitest';
import { KnnClassifier } from '../../src/ml/knn';
import { evaluate } from '../../src/ml/evaluate';

// Deterministic PRNG (mulberry32) so tests never flake.
function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ANCHORS: Record<string, number[]> = {
  A: [1, 0, 0, 0],
  B: [0, 1, 0, 0],
  C: [0, 0, 1, 0],
};

function noisy(anchor: number[], rand: () => number, eps = 0.1): Float32Array {
  return new Float32Array(anchor.map((v) => v + (rand() - 0.5) * 2 * eps));
}

function trained(seed = 1): KnnClassifier {
  const rand = rng(seed);
  const clf = new KnnClassifier();
  for (const label of ['A', 'B', 'C']) {
    for (let i = 0; i < 15; i++) clf.addExample(label, noisy(ANCHORS[label], rand));
  }
  return clf;
}

const sum = (c: Record<string, number>) => Object.values(c).reduce((a, b) => a + b, 0);

describe('KnnClassifier', () => {
  it('predicts nearest class', () => {
    const clf = trained();
    const p = clf.predict(noisy(ANCHORS.A, rng(99)));
    expect(p.label).toBe('A');
    expect(p.confidences.A).toBeGreaterThan(0.8);
    expect(sum(p.confidences)).toBeCloseTo(1, 6);
  });

  it('unknown input still gets a confident label', () => {
    const clf = trained();
    const p = clf.predict(noisy([0, 0, 0, 1], rng(7), 0.05));
    expect(['A', 'B', 'C']).toContain(p.label);
    expect(Object.keys(p.confidences).sort()).toEqual(['A', 'B', 'C']);
    expect(sum(p.confidences)).toBeCloseTo(1, 6);
  });

  it('keepOnly shrinks a class', () => {
    const clf = trained();
    clf.keepOnly('A', 3);
    expect(clf.count('A')).toBe(3);
    expect(clf.count('B')).toBe(15);
    expect(clf.labels().sort()).toEqual(['A', 'B', 'C']);
  });

  it('keepOnly keeps the first examples', () => {
    const clf = new KnnClassifier();
    clf.addExample('A', new Float32Array([1, 0, 0, 0]));
    clf.addExample('A', new Float32Array([0, 1, 0, 0]));
    clf.addExample('B', new Float32Array([0, 0, 1, 0]));
    clf.keepOnly('A', 1);
    expect(clf.predict(new Float32Array([1, 0, 0, 0]), 1).label).toBe('A');
    expect(clf.toJSON().examples.A.length).toBe(1);
    expect(clf.toJSON().examples.A[0][0]).toBeCloseTo(1, 6);
  });

  it('removeLabel deletes the label and its examples', () => {
    const clf = trained();
    clf.removeLabel('B');
    expect(clf.labels()).toEqual(['A', 'C']);
    expect(clf.count('B')).toBe(0);
    expect(Object.keys(clf.toJSON().examples)).toEqual(['A', 'C']);
    expect(Object.keys(clf.predict(noisy(ANCHORS.B, rng(3))).confidences).sort()).toEqual(['A', 'C']);
  });

  it('removeLabel of an unknown label does nothing', () => {
    const clf = trained();
    clf.removeLabel('Z');
    expect(clf.labels()).toEqual(['A', 'B', 'C']);
  });

  it('round-trips through JSON', () => {
    const clf = trained();
    const copy = KnnClassifier.fromJSON(JSON.parse(JSON.stringify(clf.toJSON())));
    const rand = rng(5);
    for (let i = 0; i < 10; i++) {
      const v = noisy([rand(), rand(), rand(), rand()], rand, 0.2);
      expect(copy.predict(v)).toEqual(clf.predict(v));
    }
    expect(copy.count('B')).toBe(15);
  });

  it('clear removes everything', () => {
    const clf = trained();
    clf.clear();
    expect(clf.labels()).toEqual([]);
    expect(() => clf.predict(new Float32Array([1, 0, 0, 0]))).toThrow();
  });

  it('predict with no examples throws', () => {
    expect(() => new KnnClassifier().predict(new Float32Array([1, 0, 0, 0]))).toThrow();
  });
});

describe('evaluate', () => {
  it('counts', () => {
    const clf = trained();
    const rand = rng(42);
    const tests = [
      ...Array.from({ length: 4 }, () => ({ label: 'A', vec: noisy(ANCHORS.A, rand) })),
      ...Array.from({ length: 3 }, () => ({ label: 'B', vec: noisy(ANCHORS.B, rand) })),
      // three deliberately mislabelled: C-looking vectors labelled A, B
      { label: 'A', vec: noisy(ANCHORS.C, rand) },
      { label: 'B', vec: noisy(ANCHORS.C, rand) },
      { label: 'B', vec: noisy(ANCHORS.C, rand) },
    ];
    const r = evaluate(clf, tests);
    expect(r.correct).toBe(7);
    expect(r.total).toBe(10);
    expect(r.perLabel.A).toEqual({ correct: 4, total: 5 });
    expect(r.perLabel.B).toEqual({ correct: 3, total: 5 });
  });
});
