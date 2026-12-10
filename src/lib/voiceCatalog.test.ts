import { describe, expect, it } from 'vitest';
import { buildVoiceCatalog, isNoveltyVoice } from './voiceCatalog';
import type { TtsVoice } from '../tts';

const voices: TtsVoice[] = [
  {
    id: 'browser:bad',
    engine: 'browser',
    name: 'Bad News',
    lang: 'en-US',
  },
  {
    id: 'browser:aria',
    engine: 'browser',
    name: 'Microsoft Aria Online (Natural)',
    lang: 'en-US',
    natural: true,
  },
  {
    id: 'browser:samantha',
    engine: 'browser',
    name: 'Samantha',
    lang: 'en-US',
  },
  {
    id: 'browser:fred',
    engine: 'browser',
    name: 'Fred',
    lang: 'en-US',
  },
  {
    id: 'gemini:Kore',
    engine: 'gemini',
    name: 'Kore',
    lang: 'en-US',
    natural: true,
  },
  {
    id: 'gemini:Achird',
    engine: 'gemini',
    name: 'Achird',
    lang: 'en-US',
    natural: true,
  },
  {
    id: 'gemini:Zephyr',
    engine: 'gemini',
    name: 'Zephyr',
    lang: 'en-US',
    natural: true,
  },
];

describe('voice catalog', () => {
  it('exposes only clearly educational recommended voices', () => {
    const catalog = buildVoiceCatalog(voices);
    const ids = catalog.recommended.map((voice) => voice.id);
    expect(ids).toContain('browser:aria');
    expect(ids).toContain('browser:samantha');
    expect(ids).toContain('gemini:Kore');
    expect(ids).toContain('gemini:Achird');
    expect(ids).not.toContain('browser:bad');
    expect(catalog.recommended.length).toBeLessThanOrEqual(8);
  });

  it('puts the remaining voices in the more list and filters novelty voices', () => {
    const catalog = buildVoiceCatalog(voices);
    expect(catalog.others.map((voice) => voice.id)).toContain('browser:fred');
    expect(catalog.others.map((voice) => voice.id)).toContain('gemini:Zephyr');
    expect(catalog.others.map((voice) => voice.id)).not.toContain('browser:bad');
  });

  it('recognizes novelty and character voices', () => {
    expect(isNoveltyVoice(voices[0]!)).toBe(true);
    expect(
      isNoveltyVoice({
        id: 'browser:grandma',
        engine: 'browser',
        name: 'Grandma (영어(미국))',
        lang: 'en-US',
      }),
    ).toBe(true);
    expect(isNoveltyVoice(voices[1]!)).toBe(false);
  });
});
