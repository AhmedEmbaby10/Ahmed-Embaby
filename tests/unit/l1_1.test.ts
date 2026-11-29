import { describe, it, expect } from 'vitest';
import { hasTrainedNoor, resolveNames } from '../../src/lessons/l1_1';
import { KnnClassifier } from '../../src/ml/knn';

const defaults = ['pen', 'cup', 'book'];

describe('resolveNames', () => {
  it('trims names and uses the default for empty boxes', () => {
    expect(resolveNames(['  Ball ', '', '   '], defaults)).toEqual({ ok: true, names: ['Ball', 'cup', 'book'] });
  });

  it('cuts names to 20 characters', () => {
    const r = resolveNames(['x'.repeat(25), '', ''], defaults);
    expect(r).toEqual({ ok: true, names: ['x'.repeat(20), 'cup', 'book'] });
  });

  it('rejects a repeated name, ignoring case, and points at the repeat', () => {
    expect(resolveNames(['Ball', 'ball', ''], defaults)).toEqual({ ok: false, taken: 1 });
  });

  it('rejects a typed name that matches a default used by an empty box', () => {
    expect(resolveNames(['', '', 'pen'], defaults)).toEqual({ ok: false, taken: 2 });
  });
});

describe('hasTrainedNoor', () => {
  const done = { lessonDone: { '1.1': true }, classNames: ['pen', 'cup', 'book'] };
  const trained = (labels: string[]) => {
    const clf = new KnnClassifier();
    labels.forEach((l, i) => clf.addExample(l, new Float32Array([i + 1, 1])));
    return clf;
  };

  it('is true when 1.1 is done and the model has exactly the saved names', () => {
    expect(hasTrainedNoor(done, trained(['book', 'pen', 'cup']))).toBe(true);
  });

  it('is false before 1.1 is finished', () => {
    expect(hasTrainedNoor({ ...done, lessonDone: { '1.1': false } }, trained(['pen', 'cup', 'book']))).toBe(false);
  });

  it('is false when the model and the names disagree', () => {
    expect(hasTrainedNoor(done, trained(['pen', 'cup']))).toBe(false);
    expect(hasTrainedNoor(done, trained(['pen', 'cup', 'ball']))).toBe(false);
    expect(hasTrainedNoor(done, new KnnClassifier())).toBe(false);
  });
});
