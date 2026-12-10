import type { EngineMode } from '../types';
import type { TtsVoice } from '../tts';

export function chooseDefaultVoice(voices: TtsVoice[], mode: EngineMode): string {
  const gemini = voices.find((voice) => voice.engine === 'gemini');
  if ((mode === 'gemini' || mode === 'auto') && gemini) return gemini.id;
  const browser =
    voices.find((voice) => voice.engine === 'browser' && voice.natural) ??
    voices.find((voice) => voice.engine === 'browser');
  return browser?.id ?? 'browser:default';
}

export function resolveVoiceId(
  voices: TtsVoice[],
  savedVoiceId: string | null,
  mode: EngineMode,
): string {
  return savedVoiceId ?? chooseDefaultVoice(voices, mode);
}
