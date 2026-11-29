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
