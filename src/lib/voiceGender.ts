import type { Speaker } from '../types';

const FEMALE_NAMES = [
  'aria',
  'jenny',
  'libby',
  'sonia',
  'natasha',
  'samantha',
  'ava',
  'allison',
  'susan',
  'karen',
  'moira',
  'tessa',
  'serena',
  'victoria',
  'fiona',
  'zira',
  'emma',
  'joanna',
  'salli',
  'kimberly',
  'ivy',
  'kendra',
  'nicole',
  'amy',
  'heera',
  'kalpana',
  'google us english',
  'google uk english female',
];

const MALE_NAMES = [
  'guy',
  'ryan',
  'daniel',
  'david',
  'mark',
  'alex',
  'fred',
  'tom',
  'oliver',
  'aaron',
  'arthur',
  'brian',
  'matthew',
  'joey',
  'justin',
  'google uk english male',
];

function normalize(name: string): string {
  return name
    .toLowerCase()
    .replace(/\(.*$/, '')
    .replace(/[\u2010-\u2015]/g, '-')
    .trim();
}

function containsPhrase(haystack: string, phrase: string): boolean {
  return haystack === phrase || haystack.includes(phrase);
}

/**
 * 브라우저 음성 이름에서 성별을 추정한다.
 * 확실하지 않으면 undefined를 돌려주고, UI에서는 '성별 미확인'으로 표시한다.
 */
export function inferBrowserVoiceGender(name: string): Speaker | undefined {
  const base = normalize(name);
  if (!base) return undefined;

  if (/\bfemale\b|\bwoman\b|\bgirl\b/.test(base)) return 'female';
  if (/\bmale\b|\bman\b|\bboy\b/.test(base)) return 'male';

  if (FEMALE_NAMES.some((candidate) => containsPhrase(base, candidate))) {
    return 'female';
  }
  if (MALE_NAMES.some((candidate) => containsPhrase(base, candidate))) {
    return 'male';
  }
  return undefined;
}

export function speakerLabel(speaker: Speaker): string {
  return speaker === 'male' ? '남성' : '여성';
}

export function oppositeSpeaker(speaker: Speaker): Speaker {
  return speaker === 'male' ? 'female' : 'male';
}
