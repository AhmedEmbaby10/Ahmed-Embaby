import { describe, it, expect } from 'vitest';
import { resolveNames } from '../../src/lessons/l1_1';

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
