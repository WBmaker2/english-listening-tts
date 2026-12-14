import type { EngineMode, LessonSettings, Speaker } from '../types';
import type { TtsVoice } from '../tts';
import { buildVoiceCatalog, isNoveltyVoice } from './voiceCatalog';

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

export type DialogueVoicePair = {
  male: string | null;
  female: string | null;
  warning?: string;
};

const GEMINI_MALE_ORDER = ['charon', 'puck', 'orus', 'alnilam', 'algieba'];
const GEMINI_FEMALE_ORDER = ['kore', 'aoede', 'sulafat', 'leda', 'callirrhoe'];

const BROWSER_MALE_ORDER = [
  'guy',
  'ryan',
  'daniel',
  'david',
  'alex',
  'fred',
  'google uk english male',
];
const BROWSER_FEMALE_ORDER = [
  'aria',
  'jenny',
  'samantha',
  'ava',
  'allison',
  'zira',
  'google us english',
  'google uk english female',
];

function usableVoices(voices: TtsVoice[]): TtsVoice[] {
  return voices.filter(
    (voice) => voice.engine === 'gemini' || !isNoveltyVoice(voice),
  );
}

function orderScore(voice: TtsVoice, order: string[]): number {
  const name = voice.name.toLowerCase();
  const index = order.findIndex((candidate) => name.includes(candidate));
  return index === -1 ? order.length : index;
}

function pickByGender(
  voices: TtsVoice[],
  gender: Speaker,
  engine: 'browser' | 'gemini',
  order: string[],
): string | null {
  const candidates = voices.filter(
    (voice) => voice.engine === engine && voice.gender === gender,
  );
  if (candidates.length === 0) return null;
  const sorted = [...candidates].sort((a, b) => {
    if (a.natural !== b.natural) return a.natural ? -1 : 1;
    return orderScore(a, order) - orderScore(b, order) || a.name.localeCompare(b.name);
  });
  return sorted[0]?.id ?? null;
}

function pairWarning(male: string | null, female: string | null): string | undefined {
  if (male && female) return undefined;
  if (!male && !female) {
    return '남성·여성 목소리를 찾지 못했습니다. 목록에서 직접 골라 주세요.';
  }
  return `${
    male ? '여성' : '남성'
  } 역할 목소리를 찾지 못했습니다. 다른 목소리로 대신 읽거나 목록에서 직접 골라 주세요.`;
}

/**
 * 현재 사용할 수 있는 음성에서 남녀 대화용 기본 쌍을 고른다.
 * 저장된 선택이 없을 때만 사용한다.
 */
export function chooseDialogueVoicePair(
  voices: TtsVoice[],
  mode: EngineMode,
): DialogueVoicePair {
  const usable = usableVoices(voices);
  const geminiAvailable = usable.some((voice) => voice.engine === 'gemini');

  if ((mode === 'gemini' || mode === 'auto') && geminiAvailable) {
    const male = pickByGender(usable, 'male', 'gemini', GEMINI_MALE_ORDER);
    const female = pickByGender(usable, 'female', 'gemini', GEMINI_FEMALE_ORDER);
    if (male && female) {
      return { male, female };
    }
  }

  const browserMale = pickByGender(
    usable,
    'male',
    'browser',
    BROWSER_MALE_ORDER,
  );
  const browserFemale = pickByGender(
    usable,
    'female',
    'browser',
    BROWSER_FEMALE_ORDER,
  );
  if (browserMale || browserFemale) {
    return {
      male: browserMale,
      female: browserFemale,
      warning: pairWarning(browserMale, browserFemale),
    };
  }

  // 마지막으로 엔진을 가리지 않고 성별만 맞는 음성을 찾는다.
  const male = pickByGender(usable, 'male', 'browser', BROWSER_MALE_ORDER) ??
    pickByGender(usable, 'male', 'gemini', GEMINI_MALE_ORDER);
  const female =
    pickByGender(usable, 'female', 'browser', BROWSER_FEMALE_ORDER) ??
    pickByGender(usable, 'female', 'gemini', GEMINI_FEMALE_ORDER);
  return { male, female, warning: pairWarning(male, female) };
}

/**
 * 세트에 저장된 남녀 목소리를 우선 사용하고, 없거나 사라진 경우 자동 쌍으로 보완한다.
 */
export function resolveDialogueVoicePair(
  voices: TtsVoice[],
  settings: Pick<
    LessonSettings,
    'dialogueMaleVoiceId' | 'dialogueFemaleVoiceId'
  > | null | undefined,
  mode: EngineMode,
): DialogueVoicePair {
  const auto = chooseDialogueVoicePair(voices, mode);
  const available = new Set(voices.map((voice) => voice.id));
  const male =
    settings?.dialogueMaleVoiceId && available.has(settings.dialogueMaleVoiceId)
      ? settings.dialogueMaleVoiceId
      : auto.male;
  const female =
    settings?.dialogueFemaleVoiceId &&
    available.has(settings.dialogueFemaleVoiceId)
      ? settings.dialogueFemaleVoiceId
      : auto.female;
  return { male, female, warning: pairWarning(male, female) };
}

export function browserFallbackForGender(
  voices: TtsVoice[],
  gender: Speaker,
): string | null {
  return pickByGender(
    voices.filter((voice) => voice.engine === 'browser'),
    gender,
    'browser',
    gender === 'male' ? BROWSER_MALE_ORDER : BROWSER_FEMALE_ORDER,
  );
}

export function voiceDisplayName(voices: TtsVoice[], voiceId: string | null): string {
  if (!voiceId) return '자동 선택';
  return voices.find((voice) => voice.id === voiceId)?.name ?? '선택한 음성';
}
