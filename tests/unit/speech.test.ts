// @vitest-environment happy-dom
import { describe, it, expect, afterEach } from 'vitest';
import { canSpeak, speak } from '../../src/speech';
import { renderNoor } from '../../src/noor/noor';
import { setLang } from '../../src/i18n';

const listeners = new Set<() => void>();
const g = globalThis as unknown as Record<string, unknown>;

function mockSynth(voices: Array<{ lang: string }>, spoken: unknown[] = []) {
  listeners.clear();
  g.speechSynthesis = {
    getVoices: () => voices,
    speak: (u: unknown) => spoken.push(u),
    cancel: () => {},
    addEventListener: (_: string, l: () => void) => listeners.add(l),
    removeEventListener: (_: string, l: () => void) => listeners.delete(l),
  };
  g.SpeechSynthesisUtterance = class {
    lang = '';
    constructor(public text: string) {}
  };
}

afterEach(() => {
  delete g.speechSynthesis;
  delete g.SpeechSynthesisUtterance;
  setLang('en');
});

describe('canSpeak', () => {
  it('is language specific', () => {
    mockSynth([{ lang: 'en-US' }]);
    expect(canSpeak('ar')).toBe(false);
    expect(canSpeak('en')).toBe(true);
  });
  it('matches ar-* voices', () => {
    mockSynth([{ lang: 'ar-SA' }]);
    expect(canSpeak('ar')).toBe(true);
  });
  it('is false without speechSynthesis', () => {
    expect(canSpeak('en')).toBe(false);
    expect(canSpeak('ar')).toBe(false);
  });
});

describe('speak', () => {
  it('speaks with the language set', () => {
    const spoken: Array<{ text: string; lang: string }> = [];
    mockSynth([{ lang: 'en-US' }], spoken);
    speak('hello', 'en');
    expect(spoken).toHaveLength(1);
    expect(spoken[0].text).toBe('hello');
    expect(spoken[0].lang).toBe('en');
  });
  it('does nothing without speechSynthesis', () => {
    expect(() => speak('hello', 'en')).not.toThrow();
  });
});

describe('renderNoor', () => {
  it('shows the line and a listen button when a voice exists', () => {
    setLang('en');
    mockSynth([{ lang: 'en-US' }]);
    const root = document.createElement('div');
    renderNoor(root, 'happy', 'Hi there');
    expect(root.textContent).toContain('Hi there');
    expect(root.querySelector('.noor-listen')).not.toBeNull();
    expect(root.querySelector('svg')).not.toBeNull();
  });
  it('renders no listen button when canSpeak is false, text stays', () => {
    setLang('ar');
    mockSynth([{ lang: 'en-US' }]);
    const root = document.createElement('div');
    renderNoor(root, 'curious', 'مرحبا');
    expect(root.querySelector('.noor-listen')).toBeNull();
    expect(root.textContent).toContain('مرحبا');
  });
  it('renders without a line and distinguishes expressions', () => {
    const root = document.createElement('div');
    renderNoor(root, 'happy');
    const a = root.querySelector('.noor-face')!.innerHTML;
    expect(root.querySelector('.noor-bubble')).toBeNull();
    renderNoor(root, 'confused');
    expect(root.querySelector('.noor-face')!.innerHTML).not.toBe(a);
  });
  it('adds the listen button when an ar voice arrives, then unsubscribes', () => {
    setLang('ar');
    const voices: Array<{ lang: string }> = [];
    mockSynth(voices);
    const root = document.createElement('div');
    document.body.append(root);
    renderNoor(root, 'happy', 'مرحبا');
    expect(root.querySelector('.noor-listen')).toBeNull();
    expect(listeners.size).toBe(1);
    voices.push({ lang: 'ar-SA' });
    [...listeners].forEach((l) => l());
    expect(root.querySelector('.noor-listen')).not.toBeNull();
    expect(listeners.size).toBe(0);
    root.remove();
  });
  it('unsubscribes when the bubble is detached', () => {
    mockSynth([]);
    const root = document.createElement('div');
    document.body.append(root);
    renderNoor(root, 'happy', 'Hi');
    root.remove();
    [...listeners].forEach((l) => l());
    expect(listeners.size).toBe(0);
  });
});
