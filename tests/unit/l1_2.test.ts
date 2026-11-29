import { describe, it, expect } from 'vitest';
import { hasNoorToTest, TEST_FRAMES } from '../../src/lessons/l1_2';
import { KnnClassifier } from '../../src/ml/knn';

const trained = (labels: string[]) => {
  const clf = new KnnClassifier();
  labels.forEach((l, i) => clf.addExample(l, new Float32Array([i + 1, 1])));
  return clf;
};

describe('hasNoorToTest', () => {
  it('is true when every saved name has examples in the model', () => {
    expect(hasNoorToTest(['pen', 'cup', 'book'], trained(['book', 'pen', 'cup']))).toBe(true);
  });

  it('is false for an empty model or no saved names', () => {
    expect(hasNoorToTest(['pen', 'cup', 'book'], new KnnClassifier())).toBe(false);
    expect(hasNoorToTest([], trained(['pen']))).toBe(false);
  });

  it('is false when a saved name has no examples', () => {
    expect(hasNoorToTest(['pen', 'cup', 'book'], trained(['pen', 'cup']))).toBe(false);
  });

  it('takes 5 test frames per thing', () => {
    expect(TEST_FRAMES).toBe(5);
  });
});
