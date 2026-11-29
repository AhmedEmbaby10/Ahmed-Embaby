import type { KnnClassifier } from './knn';

export type EvaluationResult = {
  correct: number;
  total: number;
  perLabel: Record<string, { correct: number; total: number }>;
};

export function evaluate(
  clf: KnnClassifier,
  tests: { label: string; vec: Float32Array }[],
): EvaluationResult {
  const perLabel: EvaluationResult['perLabel'] = {};
  let correct = 0;
  for (const { label, vec } of tests) {
    const entry = (perLabel[label] ??= { correct: 0, total: 0 });
    entry.total += 1;
    if (clf.predict(vec).label === label) {
      entry.correct += 1;
      correct += 1;
    }
  }
  return { correct, total: tests.length, perLabel };
}
