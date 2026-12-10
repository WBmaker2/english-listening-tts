import type { EngineMode } from '../types';
import type { TtsVoice } from '../tts';
import { buildVoiceCatalog } from './voiceCatalog';

export function chooseDefaultVoice(voices: TtsVoice[], mode: EngineMode): string {
  const catalog = buildVoiceCatalog(voices);
  const gemini = catalog.recommended.find((voice) => voice.engine === 'gemini');
  if ((mode === 'gemini' || mode === 'auto') && gemini) return gemini.id;
  const browser = catalog.recommended.find(
    (voice) => voice.engine === 'browser',
  );
  if (browser) return browser.id;
  const first = catalog.recommended[0];
  if (first) return first.id;
  return 'browser:default';
}

export function resolveVoiceId(
  voices: TtsVoice[],
  savedVoiceId: string | null,
  mode: EngineMode,
): string {
  return savedVoiceId ?? chooseDefaultVoice(voices, mode);
}
