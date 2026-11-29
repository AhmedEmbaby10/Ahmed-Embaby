import type { Lang } from './i18n';

function synth(): SpeechSynthesis | undefined {
  return typeof speechSynthesis === 'undefined' ? undefined : speechSynthesis;
}

export function canSpeak(lang: Lang): boolean {
  const s = synth();
  if (!s || typeof s.getVoices !== 'function') return false;
  return s.getVoices().some((v) => v.lang.toLowerCase().startsWith(lang));
}

export function speak(text: string, lang: Lang): void {
  const s = synth();
  if (!s || typeof SpeechSynthesisUtterance === 'undefined') return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang;
  s.cancel();
  s.speak(utterance);
}

/** Voices often load late on Android; calls back whenever the list changes. */
export function onVoicesChanged(listener: () => void): void {
  synth()?.addEventListener?.('voiceschanged', listener);
}
