import type { TtsVoice } from '../tts';

const NOVELTY_VOICE_NAMES = new Set([
  'bad news',
  'bahh',
  'bells',
  'boing',
  'bubbles',
  'cellos',
  'deranged',
  'good news',
  'hysterical',
  'jester',
  'junior',
  'organ',
  'pipe organ',
  'ralph',
  'superstar',
  'trinoids',
  'tricky',
  'whisper',
  'wobble',
  'zarvox',
]);

const CHARACTER_VOICE_NAMES = new Set([
  'eddy',
  'flo',
  'grandma',
  'grandpa',
  'reed',
  'rocko',
  'sandy',
  'shelley',
]);

const GOOD_BROWSER_NAMES = [
  'aria',
  'guy',
  'jenny',
  'libby',
  'sonia',
  'natasha',
  'ryan',
  'samantha',
  'ava',
  'allison',
  'susan',
  'daniel',
  'david',
  'zira',
  'mark',
  'karen',
  'moira',
  'tessa',
  'serena',
  'alex',
  'google us english',
  'google uk english female',
  'google uk english male',
];

const GEMINI_RECOMMENDED_ORDER = [
  'Kore',
  'Charon',
  'Aoede',
  'Sulafat',
  'Achird',
  'Alnilam',
];

function baseVoiceName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\(.*$/, '')
    .trim();
}

export function isNoveltyVoice(voice: TtsVoice): boolean {
  const base = baseVoiceName(voice.name);
  return (
    NOVELTY_VOICE_NAMES.has(base) || CHARACTER_VOICE_NAMES.has(base)
  );
}

function isBrowserRecommended(voice: TtsVoice): boolean {
  if (voice.engine !== 'browser' || isNoveltyVoice(voice)) return false;
  if (voice.natural) return true;
  const name = voice.name.toLowerCase();
  return GOOD_BROWSER_NAMES.some((candidate) => name.includes(candidate));
}

function isGeminiRecommended(voice: TtsVoice): boolean {
  return (
    voice.engine === 'gemini' &&
    GEMINI_RECOMMENDED_ORDER.includes(voice.id.replace(/^gemini:/, ''))
  );
}

function browserSort(a: TtsVoice, b: TtsVoice): number {
  if (a.natural !== b.natural) return a.natural ? -1 : 1;
  const aUs = a.lang === 'en-US' ? 0 : 1;
  const bUs = b.lang === 'en-US' ? 0 : 1;
  if (aUs !== bUs) return aUs - bUs;
  return a.name.localeCompare(b.name);
}

function geminiSort(a: TtsVoice, b: TtsVoice): number {
  const aName = a.id.replace(/^gemini:/, '');
  const bName = b.id.replace(/^gemini:/, '');
  return (
    GEMINI_RECOMMENDED_ORDER.indexOf(aName) -
    GEMINI_RECOMMENDED_ORDER.indexOf(bName)
  );
}

export type VoiceCatalog = {
  recommended: TtsVoice[];
  others: TtsVoice[];
};

/**
 * 교육용으로 추천할 음성을 앞에 두고, 나머지는 '더보기' 뒤로 보낸다.
 * 장난스러운 음성과 캐릭터 음성은 전체 목록에서도 제외한다.
 */
export function buildVoiceCatalog(voices: TtsVoice[]): VoiceCatalog {
  const usable = voices.filter(
    (voice) => voice.engine === 'gemini' || !isNoveltyVoice(voice),
  );
  const browserRecommended = usable
    .filter(isBrowserRecommended)
    .sort(browserSort)
    .slice(0, 4);
  const geminiRecommended = usable
    .filter(isGeminiRecommended)
    .sort(geminiSort)
    .slice(0, 4);

  const recommended = [...browserRecommended, ...geminiRecommended];
  if (recommended.length === 0) {
    recommended.push(
      ...usable
        .filter((voice) => voice.engine === 'browser')
        .sort(browserSort)
        .slice(0, 3),
      ...usable
        .filter((voice) => voice.engine === 'gemini')
        .sort(geminiSort)
        .slice(0, 2),
    );
  }

  const recommendedIds = new Set(recommended.map((voice) => voice.id));
  const others = usable
    .filter((voice) => !recommendedIds.has(voice.id))
    .sort((a, b) => {
      if (a.engine !== b.engine) return a.engine === 'browser' ? -1 : 1;
      return a.engine === 'browser' ? browserSort(a, b) : geminiSort(a, b);
    });

  return { recommended, others };
}
