// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest';
import { cleanName, NAME_MAX } from '../../src/screens/end';
import {
  CAUSES, CORRECT_CAUSE, CORRECT_FIX, FIXES, assessmentDetail, fixNoorPicture, isCorrectCause, isCorrectFix,
} from '../../src/screens/fixNoor';
import { summarise } from '../../src/state';

describe('cleanName', () => {
  it('trims and limits to 20 characters', () => {
    expect(NAME_MAX).toBe(20);
    expect(cleanName('  Sara  ')).toBe('Sara');
    expect(cleanName('a'.repeat(25))).toBe('a'.repeat(20));
  });
  it('treats blank as no name', () => {
    expect(cleanName('')).toBeUndefined();
    expect(cleanName('   ')).toBeUndefined();
  });
  it('does not cut an Arabic name in the middle of a character', () => {
    expect(cleanName('محمد'.repeat(6))).toHaveLength(20);
  });
});

describe('Fix Noor answers', () => {
  it('has exactly one right cause and one right fix among three', () => {
    expect(CAUSES.filter(isCorrectCause)).toEqual([CORRECT_CAUSE]);
    expect(FIXES.filter(isCorrectFix)).toEqual([CORRECT_FIX]);
    expect(CAUSES).toHaveLength(3);
    expect(FIXES).toHaveLength(3);
  });
  it('formats the log detail the observer reads', () => {
    expect(assessmentDetail('color', 'many')).toBe('cause=color;fix=many');
  });
  it('draws three orange cats and one black cat inline', () => {
    const svg = fixNoorPicture();
    expect(svg.match(/#f4902c/g)!.length).toBeGreaterThanOrEqual(3);
    expect(svg).toContain('#23283a');
    expect(svg).not.toMatch(/<image|href=|http/);
  });
});

describe('summarise keeps the first assessment', () => {
  it('ignores a later assessment event', () => {
    const s = summarise([
      { at: 1, event: 'assessment', detail: 'cause=few;fix=many' },
      { at: 2, event: 'assessment', detail: 'cause=color;fix=many' },
    ]);
    expect(s.assessment).toBe('cause=few;fix=many');
  });
});
