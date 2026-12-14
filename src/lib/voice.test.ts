import { describe, expect, it } from 'vitest';
import {
  browserFallbackForGender,
  chooseDialogueVoicePair,
  resolveDialogueVoicePair,
  voiceDisplayName,
} from './voice';
import type { TtsVoice } from '../tts';

const voices: TtsVoice[] = [
  {
    id: 'browser:fred',
    engine: 'browser',
    name: 'Microsoft Fred',
    lang: 'en-US',
    gender: 'male',
  },
  {
    id: 'browser:samantha',
    engine: 'browser',
    name: 'Samantha',
    lang: 'en-US',
    gender: 'female',
    natural: true,
  },
  {
    id: 'gemini:Charon',
    engine: 'gemini',
    name: 'Charon',
    lang: 'en-US',
    gender: 'male',
    natural: true,
  },
  {
    id: 'gemini:Kore',
    engine: 'gemini',
    name: 'Kore',
    lang: 'en-US',
    gender: 'female',
    natural: true,
  },
];

describe('dialogue voice selection', () => {
  it('uses browser voices in browser mode', () => {
    const pair = chooseDialogueVoicePair(voices, 'browser');
    expect(pair).toMatchObject({
      male: 'browser:fred',
      female: 'browser:samantha',
    });
  });

  it('prefers Gemini voices in Gemini and auto modes', () => {
    expect(chooseDialogueVoicePair(voices, 'gemini')).toMatchObject({
      male: 'gemini:Charon',
      female: 'gemini:Kore',
    });
    expect(chooseDialogueVoicePair(voices, 'auto')).toMatchObject({
      male: 'gemini:Charon',
      female: 'gemini:Kore',
    });
  });

  it('keeps saved roles and fills missing roles automatically', () => {
    const saved = resolveDialogueVoicePair(
      voices,
      {
        dialogueMaleVoiceId: 'browser:fred',
        dialogueFemaleVoiceId: null,
      },
      'browser',
    );
    expect(saved.male).toBe('browser:fred');
    expect(saved.female).toBe('browser:samantha');
    expect(saved.warning).toBeUndefined();
  });

  it('falls back when a saved voice is no longer installed', () => {
    const pair = resolveDialogueVoicePair(
      voices,
      {
        dialogueMaleVoiceId: 'browser:missing',
        dialogueFemaleVoiceId: 'browser:missing',
      },
      'browser',
    );
    expect(pair.male).toBe('browser:fred');
    expect(pair.female).toBe('browser:samantha');
  });

  it('returns a same-gender browser fallback and display names', () => {
    expect(browserFallbackForGender(voices, 'male')).toBe('browser:fred');
    expect(browserFallbackForGender(voices, 'female')).toBe(
      'browser:samantha',
    );
    expect(voiceDisplayName(voices, 'browser:samantha')).toBe('Samantha');
    expect(voiceDisplayName(voices, null)).toBe('자동 선택');
  });
});
