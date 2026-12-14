import type { LessonSettings, Sentence, Speaker } from '../types';
import { oppositeSpeaker } from '../lib/voiceGender';

export type QueueItem = {
  sentenceId: string;
  text: string;
  speakText: string;
  sourceIndex: number;
  questionIndex: number;
  repeatIndex: number;
  repeatTotal: number;
  gapMs: number;
  speaker: Speaker | null;
};

export type QueueSettings = Pick<
  LessonSettings,
  'repeatCount' | 'shuffle' | 'gapSeconds'
> &
  Partial<Pick<LessonSettings, 'dialogueMode' | 'dialogueStartSpeaker'>>;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap]!, copy[index]!];
  }
  return copy;
}

function hasSpeakableText(sentence: Sentence): boolean {
  return Boolean(sentence.text.trim() || sentence.speakText?.trim());
}

/**
 * 대화 모드에서 대사(줄)별 화자를 배정한다.
 * 문장 부호가 아니라 입력된 줄 순서를 기준으로 하고, 명시된 화자가 있으면 그 값을 우선한다.
 */
export function buildSpeakerAssignments(
  sentences: Sentence[],
  settings: Pick<LessonSettings, 'dialogueMode'> &
    Partial<Pick<LessonSettings, 'dialogueStartSpeaker'>>,
): Map<string, Speaker> {
  const assignments = new Map<string, Speaker>();
  if (!settings.dialogueMode) return assignments;

  let lastSpeaker: Speaker | null = null;
  const start = settings.dialogueStartSpeaker ?? 'male';
  for (const sentence of sentences) {
    if (!hasSpeakableText(sentence)) continue;
    const speaker: Speaker =
      sentence.speaker ??
      (lastSpeaker === null ? start : oppositeSpeaker(lastSpeaker));
    assignments.set(sentence.id, speaker);
    lastSpeaker = speaker;
  }
  return assignments;
}

export function buildQueue(
  sentences: Sentence[],
  settings: QueueSettings,
): QueueItem[] {
  const dialogueMode = settings.dialogueMode ?? false;
  const entries = sentences
    .map((sentence, sourceIndex) => ({ sentence, sourceIndex }))
    .filter(({ sentence }) => hasSpeakableText(sentence));
  const ordered =
    dialogueMode || !settings.shuffle ? entries : shuffle(entries);
  const globalRepeat = clamp(settings.repeatCount, 1, 3);
  const globalGapMs = clamp(settings.gapSeconds, 1, 10) * 1000;
  const speakers = buildSpeakerAssignments(sentences, {
    dialogueMode,
    dialogueStartSpeaker: settings.dialogueStartSpeaker,
  });

  return ordered.flatMap(({ sentence, sourceIndex }, questionIndex) => {
    const repeatTotal = clamp(sentence.repeatCount ?? globalRepeat, 1, 3);
    const gapMs =
      clamp(sentence.gapSeconds ?? globalGapMs / 1000, 1, 10) * 1000;
    const speakText = sentence.speakText?.trim() || sentence.text;
    return Array.from({ length: repeatTotal }, (_, repeatIndex) => ({
      sentenceId: sentence.id,
      text: sentence.text,
      speakText,
      sourceIndex,
      questionIndex,
      repeatIndex,
      repeatTotal,
      gapMs,
      speaker: speakers.get(sentence.id) ?? null,
    }));
  });
}

export function buildSingleItem(
  sentence: Sentence,
  sourceIndex: number,
  fallbackGapSeconds = 3,
  speaker: Speaker | null = null,
): QueueItem {
  return {
    sentenceId: sentence.id,
    text: sentence.text,
    speakText: sentence.speakText?.trim() || sentence.text,
    sourceIndex,
    questionIndex: sourceIndex,
    repeatIndex: 0,
    repeatTotal: 1,
    gapMs: clamp(sentence.gapSeconds ?? fallbackGapSeconds, 1, 10) * 1000,
    speaker,
  };
}

export function gapAfterItem(
  current: QueueItem | null,
  next: QueueItem | null,
): number {
  if (!next) return 0;
  if (current && current.sentenceId === next.sentenceId) return 800;
  return current?.gapMs ?? 3000;
}

export function withGapOverride(items: QueueItem[], gapMs: number): QueueItem[] {
  if (gapMs <= 0) return items;
  return items.map((item) => ({ ...item, gapMs }));
}
