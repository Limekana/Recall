import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';

/** Languages offered for a set's sides. Whether a voice exists depends on the device. */
export const SPEECH_LANGUAGES = [
  ['sv-SE', 'Swedish'], ['fi-FI', 'Finnish'], ['en-US', 'English (US)'], ['en-GB', 'English (UK)'], ['de-DE', 'German'],
  ['fr-FR', 'French'], ['es-ES', 'Spanish'], ['it-IT', 'Italian'], ['pt-PT', 'Portuguese'], ['nb-NO', 'Norwegian'],
  ['da-DK', 'Danish'], ['nl-NL', 'Dutch'], ['et-EE', 'Estonian'], ['pl-PL', 'Polish'], ['ru-RU', 'Russian'],
  ['ja-JP', 'Japanese'], ['ko-KR', 'Korean'], ['zh-CN', 'Chinese']
] as const;

// Android's WebView has no speech engine of its own, so the app uses the system one through a plugin.
const native = Capacitor.isNativePlatform();
export const speechSupported = native || (typeof window !== 'undefined' && 'speechSynthesis' in window);

const primary = (lang: string) => lang.toLowerCase().split(/[-_]/)[0];

/** Browsers load voices late; waits up to a second for them. */
function webVoices(): Promise<SpeechSynthesisVoice[]> {
  const voices = window.speechSynthesis.getVoices();
  if (voices.length) return Promise.resolve(voices);
  return new Promise((resolve) => {
    const done = () => {
      window.clearTimeout(timer);
      window.speechSynthesis.removeEventListener('voiceschanged', done);
      resolve(window.speechSynthesis.getVoices());
    };
    const timer = window.setTimeout(done, 1000);
    window.speechSynthesis.addEventListener('voiceschanged', done);
  });
}

/** Best voice for a language. On-device voices come first, because online ones send the text away. */
function pickVoice(voices: SpeechSynthesisVoice[], lang: string): SpeechSynthesisVoice | undefined {
  const score = (voice: SpeechSynthesisVoice) => (voice.localService ? 2 : 0) + (voice.lang.replace('_', '-') === lang ? 1 : 0);
  return voices.filter((voice) => primary(voice.lang) === primary(lang)).sort((a, b) => score(b) - score(a))[0];
}

export async function hasVoice(lang: string): Promise<boolean> {
  if (!speechSupported) return false;
  try {
    if (native) return (await TextToSpeech.isLanguageSupported({ lang })).supported;
    return Boolean(pickVoice(await webVoices(), lang));
  } catch {
    return false;
  }
}

export async function stopSpeaking(): Promise<void> {
  if (!speechSupported) return;
  try {
    if (native) await TextToSpeech.stop();
    else window.speechSynthesis.cancel();
  } catch {
    // Nothing was playing.
  }
}

export async function speak(text: string, lang?: string, rate = 1): Promise<void> {
  if (!speechSupported || !text.trim()) return;
  await stopSpeaking();
  const language = lang ?? navigator.language;
  try {
    if (native) {
      await TextToSpeech.speak({ text, lang: language, rate });
      return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language;
    utterance.rate = rate;
    utterance.voice = pickVoice(await webVoices(), language) ?? null;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Speech is an extra; studying continues without it.
  }
}
