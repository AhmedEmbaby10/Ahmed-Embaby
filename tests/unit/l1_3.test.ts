import { describe, it, expect } from 'vitest';
import { isDrop, DROP_BELOW_PERCENT } from '../../src/lessons/l1_3';

const p = (c: Record<string, number>) => ({ label: 'A', confidences: c });

describe('isDrop', () => {
  it('is true only when the top confidence is under 60%', () => {
    expect(DROP_BELOW_PERCENT).toBe(60);
    expect(isDrop(p({ A: 0.5, B: 0.3, C: 0.2 }), ['A', 'B', 'C'])).toBe(true);
    expect(isDrop(p({ A: 0.6, B: 0.4, C: 0 }), ['A', 'B', 'C'])).toBe(false);
    expect(isDrop(p({ A: 1, B: 0, C: 0 }), ['A', 'B', 'C'])).toBe(false);
  });
});

import { percentFor } from '../../src/lessons/l1_3';

describe('percentFor', () => {
  const pred = p({ A: 0.8, B: 0.2, C: 0 });
  it('gives the percent of the tapped name, not of the top class', () => {
    expect(percentFor(pred, ['A', 'B', 'C'], 'B')).toBe(20);
    expect(percentFor(pred, ['A', 'B', 'C'], 'A')).toBe(80);
  });
  it('is null with no prediction yet or an unknown name', () => {
    expect(percentFor(null, ['A', 'B', 'C'], 'A')).toBeNull();
    expect(percentFor(pred, ['A', 'B', 'C'], 'Z')).toBeNull();
  });
});
