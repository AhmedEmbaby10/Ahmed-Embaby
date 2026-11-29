import { describe, it, expect } from 'vitest';
import { backTarget, newProgress, nextLesson, summarise } from '../../src/state';
import type { LogEntry } from '../../src/storage';

const MIN = 60000;

describe('newProgress', () => {
  it('starts at the language screen with nothing done', () => {
    const p = newProgress('en');
    expect(p.lang).toBe('en');
    expect(p.current).toBe('lang');
    expect(Object.values(p.lessonDone).every((d) => !d)).toBe(true);
    expect(p.log).toEqual([]);
  });
});

describe('backTarget', () => {
  it('is the previous lesson only when it is finished', () => {
    const p = newProgress('ar');
    p.current = '1.2';
    expect(backTarget(p)).toBeNull();
    p.lessonDone['1.1'] = true;
    expect(backTarget(p)).toBe('1.1');
    p.current = '1.1';
    expect(backTarget(p)).toBeNull();
    p.current = 'intro';
    expect(backTarget(p)).toBeNull();
  });
});

describe('nextLesson', () => {
  it('follows the unit order', () => {
    expect(nextLesson('1.1')).toBe('1.2');
    expect(nextLesson('1.4')).toBe('end');
    expect(nextLesson('end')).toBeNull();
  });
});

describe('summarise', () => {
  it('adds minutes per lesson and ignores time while the app was closed', () => {
    const log: LogEntry[] = [
      { at: 0, event: 'screen', detail: 'intro' },
      { at: 1 * MIN, event: 'screen', detail: '1.1' },
      { at: 5 * MIN, event: 'capture', detail: 'pen' },
      // App closed here for an hour.
      { at: 65 * MIN, event: 'start' },
      { at: 65 * MIN, event: 'screen', detail: '1.1' },
      { at: 67 * MIN, event: 'screen', detail: '1.2' },
      { at: 70 * MIN, event: 'assessment', detail: 'cause=a;fix=b' },
      { at: 71 * MIN, event: 'feedback', detail: '😐' },
      { at: 72 * MIN, event: 'feedback', detail: '😀' },
    ];
    const s = summarise(log);
    expect(s.minutes['1.1']).toBe(6);
    expect(s.minutes['1.2']).toBe(5);
    expect(s.minutes['1.3']).toBe(0);
    expect(s.assessment).toBe('cause=a;fix=b');
    expect(s.feedback).toBe('😀');
  });

  it('handles an empty log', () => {
    const s = summarise([]);
    expect(s.minutes.end).toBe(0);
    expect(s.assessment).toBeUndefined();
    expect(s.feedback).toBeUndefined();
  });
});
