import type { Prediction } from '../ml/knn';

export const BARS_REDRAW_MS = 200;

const lastDraw = new WeakMap<HTMLElement, number>();

/**
 * Whole-number percents in the order of `names`, always totalling 100 (or 0 when
 * there is no confidence at all). The largest remainders get the leftover points.
 */
export function toPercents(confidences: Record<string, number>, names: string[]): number[] {
  const raw = names.map((n) => Math.max(0, confidences[n] ?? 0));
  const sum = raw.reduce((a, b) => a + b, 0);
  if (sum <= 0) return names.map(() => 0);
  const exact = raw.map((v) => (v / sum) * 100);
  const out = exact.map(Math.floor);
  let left = 100 - out.reduce((a, b) => a + b, 0);
  const order = exact.map((v, i) => ({ i, rem: v - Math.floor(v) })).sort((a, b) => b.rem - a.rem);
  for (const { i } of order) {
    if (left <= 0) break;
    out[i] += 1;
    left -= 1;
  }
  return out;
}

/**
 * Draws one labelled bar per name with its percent. Called from a live loop, it
 * redraws at most every 200 ms so the numbers stay readable.
 */
export function renderConfidenceBars(root: HTMLElement, p: Prediction, names: string[]): void {
  const now = Date.now();
  const last = lastDraw.get(root);
  if (last !== undefined && now >= last && now - last < BARS_REDRAW_MS) return;
  lastDraw.set(root, now);

  const percents = toPercents(p.confidences, names);
  if (root.children.length !== names.length) {
    root.classList.add('conf-bars');
    root.replaceChildren(
      ...names.map(() => {
        const row = document.createElement('div');
        row.className = 'conf-row';
        const label = document.createElement('span');
        label.className = 'conf-label';
        const track = document.createElement('span');
        track.className = 'conf-track';
        const fill = document.createElement('span');
        fill.className = 'conf-fill';
        track.append(fill);
        const value = document.createElement('span');
        value.className = 'conf-value';
        row.append(label, track, value);
        return row;
      }),
    );
  }
  names.forEach((name, i) => {
    const row = root.children[i];
    row.querySelector('.conf-label')!.textContent = name;
    (row.querySelector('.conf-fill') as HTMLElement).style.inlineSize = `${percents[i]}%`;
    row.querySelector('.conf-value')!.textContent = `${percents[i]}%`;
  });
}
