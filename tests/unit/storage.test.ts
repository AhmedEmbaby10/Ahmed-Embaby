import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { entries } from 'idb-keyval';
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
const model = () => ({ examples: { A: [[1, 0, 0]], B: [[0, 1, 0]] } });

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
