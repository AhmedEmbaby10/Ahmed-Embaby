// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { canContinue, createCaptureButton, TRAIN_MIN, TRAIN_MAX, CAPTURE_INTERVAL_MS } from '../../src/ui/capture';
import { setLang } from '../../src/i18n';

function setup(readyState = 4, max = TRAIN_MAX, min = TRAIN_MIN) {
  const video = { readyState, videoWidth: 4, videoHeight: 4 } as unknown as HTMLVideoElement;
  const embed = vi.fn(() => new Float32Array(1280));
  const frames: string[] = [];
  const counts: number[] = [];
  const button = createCaptureButton({
    video,
    embedder: { embed },
    min,
    max,
    intervalMs: CAPTURE_INTERVAL_MS,
    onFrame: (_v, thumb) => frames.push(thumb),
    onCount: (n) => counts.push(n),
  });
  return { video, embed, frames, counts, button };
}

const down = (b: HTMLElement) => b.dispatchEvent(new Event('pointerdown', { cancelable: true }));
const up = (b: HTMLElement) => b.dispatchEvent(new Event('pointerup'));

describe('canContinue', () => {
  it('needs 15 by default', () => {
    expect(canContinue(14)).toBe(false);
    expect(canContinue(15)).toBe(true);
  });
  it('accepts a custom minimum', () => {
    expect(canContinue(4, 5)).toBe(false);
    expect(canContinue(5, 5)).toBe(true);
  });
});

describe('capture loop', () => {
  beforeEach(() => {
    setLang('en');
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it('stops at 30 frames even if held longer', () => {
    const { button, counts } = setup();
    down(button);
    vi.advanceTimersByTime(20000);
    expect(counts.at(-1)).toBe(30);
    expect(counts).toHaveLength(30);
  });

  it('stops capturing on release and resumes counting on next hold', () => {
    const { button, counts } = setup();
    down(button);
    vi.advanceTimersByTime(CAPTURE_INTERVAL_MS * 3);
    up(button);
    const n = counts.length;
    vi.advanceTimersByTime(5000);
    expect(counts).toHaveLength(n);
    down(button);
    vi.advanceTimersByTime(CAPTURE_INTERVAL_MS);
    expect(counts.length).toBeGreaterThan(n);
  });

  it('honours custom max', () => {
    const { button, counts } = setup(4, 5, 5);
    down(button);
    vi.advanceTimersByTime(10000);
    expect(counts).toHaveLength(5);
  });

  it('skips frames while the video has no data', () => {
    const { button, embed, counts } = setup(1);
    down(button);
    vi.advanceTimersByTime(2000);
    expect(embed).not.toHaveBeenCalled();
    expect(counts).toHaveLength(0);
  });

  it('shows encouragement below the minimum', () => {
    const { button } = setup();
    down(button);
    up(button);
    expect(button.textContent).toContain('at least 15');
  });
});
