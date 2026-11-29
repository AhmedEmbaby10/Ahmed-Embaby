import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { entries } from 'idb-keyval';
import type { SerializedKnn } from '../../src/ml/knn';
import {
  saveProgress, loadProgress, saveModel, loadModel, logEvent, resetAll,
  type Progress,
} from '../../src/storage';

const progress = (): Progress => ({
  lang: 'ar',
  childName: 'Sara',
  classNames: ['A', 'B', 'C'],
  lessonDone: { '1.1': true, '1.2': false, '1.3': false, '1.4': false, end: false },
  current: '1.2',
  log: [],
});
const model = (): SerializedKnn => ({ examples: { A: [[1, 0, 0]], B: [[0, 1, 0]] } });

beforeEach(async () => { await resetAll(); });

describe('storage', () => {
  it('round-trips progress', async () => {
    await saveProgress(progress());
    expect(await loadProgress()).toEqual(progress());
  });

  it('round-trips model', async () => {
    await saveModel(model());
    expect(await loadModel()).toEqual(model());
  });

  it('resetAll wipes everything', async () => {
    await saveProgress(progress());
    await saveModel(model());
    await resetAll();
    expect(await loadProgress()).toBeNull();
    expect(await loadModel()).toBeNull();
  });

  it('logEvent appends with timestamp', async () => {
    await saveProgress(progress());
    const before = Date.now();
    await logEvent('lesson_start', '1.1');
    await logEvent('capture');
    const log = (await loadProgress())!.log;
    expect(log.map((e) => e.event)).toEqual(['lesson_start', 'capture']);
    expect(log[0].detail).toBe('1.1');
    expect(log[0].at).toBeGreaterThanOrEqual(before);
  });

  it('concurrent logEvent and saveProgress lose nothing', async () => {
    await saveProgress(progress());
    const next = { ...progress(), current: '1.3' as const };
    const ops = [
      logEvent('a'), logEvent('b'), saveProgress(next), logEvent('c'), logEvent('d'),
    ];
    await Promise.all(ops);
    const p = (await loadProgress())!;
    expect(p.current).toBe('1.3');
    expect(p.log.map((e) => e.event).sort()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('events logged before any progress are kept and merged on first save', async () => {
    await logEvent('early1');
    await logEvent('early2', 'x');
    expect(await loadProgress()).toBeNull();
    await saveProgress(progress());
    const log = (await loadProgress())!.log;
    expect(log.map((e) => e.event)).toEqual(['early1', 'early2']);
    expect(log[1].detail).toBe('x');
  });

  it('caps the log at the last 500 entries', async () => {
    await saveProgress(progress());
    await Promise.all(Array.from({ length: 510 }, (_, i) => logEvent('e', String(i))));
    const log = (await loadProgress())!.log;
    expect(log).toHaveLength(500);
    expect(log[0].detail).toBe('10');
    expect(log[499].detail).toBe('509');
  });

  it('stored data has no image data', async () => {
    await saveProgress(progress());
    await saveModel(model());
    await logEvent('x');
    const all = await entries();
    expect(all.length).toBeGreaterThan(0);
    for (const [, v] of all) {
      expect(v instanceof Blob).toBe(false);
      expect(JSON.stringify(v)).not.toContain('data:image');
    }
  });
});
