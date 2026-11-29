// @vitest-environment happy-dom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderConfidenceBars, toPercents } from '../../src/ui/confidenceBars';

const pred = (c: Record<string, number>) => ({ label: 'A', confidences: c });

afterEach(() => vi.useRealTimers());

describe('toPercents', () => {
  it('totals 100 (+-1) for a three-way split', () => {
    const p = toPercents({ A: 0.333, B: 0.333, C: 0.334 }, ['A', 'B', 'C']);
    const total = p.reduce((a, b) => a + b, 0);
    expect(Math.abs(total - 100)).toBeLessThanOrEqual(1);
  });

  it('keeps whole numbers and the order of names', () => {
    expect(toPercents({ A: 0.9, B: 0.1, C: 0 }, ['A', 'B', 'C'])).toEqual([90, 10, 0]);
    expect(toPercents({ A: 0.2, B: 0.8 }, ['B', 'A', 'Z'])).toEqual([80, 20, 0]);
  });

  it('is all zeros when there is no confidence', () => {
    expect(toPercents({}, ['A', 'B'])).toEqual([0, 0]);
  });
});

describe('renderConfidenceBars', () => {
  it('shows one labelled bar per name with its percent', () => {
    const root = document.createElement('div');
    renderConfidenceBars(root, pred({ A: 0.7, B: 0.3, C: 0 }), ['A', 'B', 'C']);
    const rows = root.querySelectorAll('.conf-row');
    expect(rows).toHaveLength(3);
    expect(rows[0].textContent).toContain('A');
    expect(rows[0].textContent).toContain('70%');
    expect(rows[1].textContent).toContain('30%');
  });

  it('redraws at most every 200 ms', () => {
    vi.useFakeTimers();
    vi.setSystemTime(1000);
    const root = document.createElement('div');
    renderConfidenceBars(root, pred({ A: 1, B: 0 }), ['A', 'B']);
    vi.setSystemTime(1100);
    renderConfidenceBars(root, pred({ A: 0, B: 1 }), ['A', 'B']);
    expect(root.querySelector('.conf-row')!.textContent).toContain('100%');
    vi.setSystemTime(1250);
    renderConfidenceBars(root, pred({ A: 0, B: 1 }), ['A', 'B']);
    expect(root.querySelector('.conf-row')!.textContent).toContain('0%');
    expect(root.querySelector('.conf-row')!.textContent).not.toContain('100%');
  });
});
