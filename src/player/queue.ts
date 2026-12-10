import type { LessonSettings, Sentence } from '../types';

export type QueueItem = {
  sentenceId: string;
  text: string;
  sourceIndex: number;
  repeatIndex: number;
  repeatTotal: number;
};

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap]!, copy[index]!];
  }
  return copy;
}

export function buildQueue(
  sentences: Sentence[],
  settings: Pick<LessonSettings, 'repeatCount' | 'shuffle'>,
): QueueItem[] {
  const entries = sentences
    .map((sentence, sourceIndex) => ({ sentence, sourceIndex }))
    .filter(({ sentence }) => sentence.text.trim().length > 0);
  const ordered = settings.shuffle ? shuffle(entries) : entries;
  const repeatCount = Math.min(3, Math.max(1, settings.repeatCount));
  return ordered.flatMap(({ sentence, sourceIndex }) =>
    Array.from({ length: repeatCount }, (_, repeatIndex) => ({
      sentenceId: sentence.id,
      text: sentence.text,
      sourceIndex,
      repeatIndex,
      repeatTotal: repeatCount,
    })),
  );
}

export function buildSingleItem(sentence: Sentence, sourceIndex: number): QueueItem {
  return {
    sentenceId: sentence.id,
    text: sentence.text,
    sourceIndex,
    repeatIndex: 0,
    repeatTotal: 1,
  };
}

export function gapAfterItem(
  current: QueueItem | null,
  next: QueueItem | null,
  gapSeconds: number,
): number {
  if (!next) return 0;
  if (current && current.sentenceId === next.sentenceId) return 800;
  return Math.min(10, Math.max(1, gapSeconds)) * 1000;
}
