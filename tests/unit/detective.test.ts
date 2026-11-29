import { describe, it, expect } from 'vitest';
import {
  CAUSES, CORRECT_CAUSE, FALLBACK_FRAMES, KEEP, LIVE_FRAMES,
  fallbackLabel, isCorrectCause, needsFallback, pickWeakClass, sabotage,
} from '../../src/lessons/detective';
import { KnnClassifier } from '../../src/ml/knn';

function withCounts(counts: Record<string, number>): KnnClassifier {
  const clf = new KnnClassifier();
  Object.entries(counts).forEach(([label, n], li) => {
    for (let i = 0; i < n; i++) {
      const v = new Float32Array(4);
      v[li] = 1;
      v[3] = i + 1;
      clf.addExample(label, v);
    }
  });
  return clf;
}

describe('sabotage', () => {
  it('sabotage leaves 3 and returns the removed', () => {
    const clf = withCounts({ A: 20, B: 15, C: 15 });
    const before = clf.toJSON().examples.A;
    const removed = sabotage(clf, 'A');
    expect(KEEP).toBe(3);
    expect(clf.count('A')).toBe(3);
    expect(removed).toHaveLength(17);
    expect(removed).toEqual(before.slice(3));
    expect(clf.toJSON().examples.A).toEqual(before.slice(0, 3));
    expect(clf.count('B')).toBe(15);
    expect(clf.count('C')).toBe(15);
  });

  it('removes nothing from a class that already has 3 or fewer', () => {
    const clf = withCounts({ A: 2, B: 15 });
    expect(sabotage(clf, 'A')).toEqual([]);
    expect(clf.count('A')).toBe(2);
  });
});

describe('needsFallback', () => {
  it('is true when Noor got at least 8 of 10 right', () => {
    expect(needsFallback({ correct: 8, total: 10 })).toBe(true);
    expect(needsFallback({ correct: 10, total: 10 })).toBe(true);
  });
  it('is false when Noor made enough mistakes', () => {
    expect(needsFallback({ correct: 7, total: 10 })).toBe(false);
    expect(needsFallback({ correct: 0, total: 10 })).toBe(false);
  });
  it('is false with no test frames', () => {
    expect(needsFallback({ correct: 0, total: 0 })).toBe(false);
  });
});

describe('pickWeakClass', () => {
  it('pickWeakClass chooses largest', () => {
    expect(pickWeakClass(['A', 'B', 'C'], withCounts({ A: 15, B: 22, C: 18 }))).toBe('B');
  });
  it('gives ties to the first name', () => {
    expect(pickWeakClass(['A', 'B', 'C'], withCounts({ A: 15, B: 20, C: 20 }))).toBe('B');
    expect(pickWeakClass(['C', 'B'], withCounts({ B: 20, C: 20 }))).toBe('C');
  });
});

describe('cause cards', () => {
  it('only "few pictures" is the right cause', () => {
    expect(CORRECT_CAUSE).toBe('few');
    expect(CAUSES).toEqual(['few', 'background', 'light', 'angle']);
    expect(isCorrectCause('few')).toBe(true);
    expect(CAUSES.filter((c) => !isCorrectCause(c))).toEqual(['background', 'light', 'angle']);
  });
});

describe('fallbackLabel', () => {
  it('uses the suggested name when it is free', () => {
    expect(fallbackLabel('pen 2', ['pen', 'cup', 'book'])).toBe('pen 2');
  });
  it('never reuses a name Noor already knows, ignoring case', () => {
    expect(fallbackLabel('Pen 2', ['pen', 'pen 2', 'book'])).toBe('Pen 2 2');
    expect(fallbackLabel('x', ['X', 'x 2'])).toBe('x 3');
  });
});

describe('frame counts', () => {
  it('tests 10 frames live and adds 3 pictures for the look-alike', () => {
    expect(LIVE_FRAMES).toBe(10);
    expect(FALLBACK_FRAMES).toBe(3);
  });
});
