import type { KnnClassifier } from '../ml/knn';

/** Pictures Noor keeps of the class it "forgets". */
export const KEEP = 3;
/** Frames in each live test of the weak class. */
export const LIVE_FRAMES = 10;
/** Pictures of the look-alike class, when Noor needs help making a mistake. */
export const FALLBACK_FRAMES = 3;
/** Noor "did not make enough mistakes" at or above this share right. */
const FALLBACK_AT = 0.8;

export type Cause = 'few' | 'background' | 'light' | 'angle';
export const CAUSES: readonly Cause[] = ['few', 'background', 'light', 'angle'];
/** The app made the mistake itself, so it knows the real cause. */
export const CORRECT_CAUSE: Cause = 'few';

export const isCorrectCause = (c: Cause): boolean => c === CORRECT_CAUSE;

/** The class with the most examples, so forgetting it makes the biggest difference. Ties go to the first. */
export function pickWeakClass(names: string[], clf: KnnClassifier): string {
  let best = names[0];
  for (const n of names) if (clf.count(n) > clf.count(best)) best = n;
  return best;
}

/** Keeps only the first 3 examples of `label` and returns the ones removed. */
export function sabotage(clf: KnnClassifier, label: string): number[][] {
  const removed = clf.toJSON().examples[label]?.slice(KEEP) ?? [];
  clf.keepOnly(label, KEEP);
  return removed;
}

/** True when Noor still got most of the weak class right, so the lesson needs a look-alike class. */
export function needsFallback(weakResult: { correct: number; total: number }): boolean {
  return weakResult.total > 0 && weakResult.correct / weakResult.total >= FALLBACK_AT;
}

/** `wanted`, or `wanted 2`, `wanted 3`… so the look-alike never merges into a class Noor knows. */
export function fallbackLabel(wanted: string, taken: string[]): string {
  const used = new Set(taken.map((n) => n.toLocaleLowerCase()));
  if (!used.has(wanted.toLocaleLowerCase())) return wanted;
  for (let i = 2; ; i++) {
    const name = `${wanted} ${i}`;
    if (!used.has(name.toLocaleLowerCase())) return name;
  }
}
