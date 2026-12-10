import type { LessonSettings, Sentence } from '../types';

export type QueueItem = {
  sentenceId: string;
  text: string;
  speakText: string;
  sourceIndex: number;
  questionIndex: number;
  repeatIndex: number;
  repeatTotal: number;
  gapMs: number;
};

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

export function buildQueue(
  sentences: Sentence[],
  settings: Pick<LessonSettings, 'repeatCount' | 'shuffle' | 'gapSeconds'>,
): QueueItem[] {
  const entries = sentences
    .map((sentence, sourceIndex) => ({ sentence, sourceIndex }))
    .filter(({ sentence }) => hasSpeakableText(sentence));
  const ordered = settings.shuffle ? shuffle(entries) : entries;
  const globalRepeat = clamp(settings.repeatCount, 1, 3);
  const globalGapMs = clamp(settings.gapSeconds, 1, 10) * 1000;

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
    }));
  });
}

export function buildSingleItem(
  sentence: Sentence,
  sourceIndex: number,
  fallbackGapSeconds = 3,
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
