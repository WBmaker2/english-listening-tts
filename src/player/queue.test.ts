import { describe, expect, it, vi } from 'vitest';
import { buildQueue, buildSingleItem, gapAfterItem, withGapOverride } from './queue';
import type { Sentence } from '../types';

const sentences: Sentence[] = [
  { id: 'a', text: 'First sentence.' },
  { id: 'b', text: 'Second sentence.' },
  { id: 'c', text: '   ' },
];

describe('queue building', () => {
  it('repeats each sentence consecutively and skips empty rows', () => {
    const queue = buildQueue(sentences, {
      repeatCount: 2,
      shuffle: false,
      gapSeconds: 3,
    });
    expect(queue).toHaveLength(4);
    expect(queue.map((item) => item.sentenceId)).toEqual(['a', 'a', 'b', 'b']);
    expect(queue[0]).toMatchObject({
      sourceIndex: 0,
      questionIndex: 0,
      repeatIndex: 0,
      repeatTotal: 2,
      gapMs: 3000,
    });
    expect(queue[3]).toMatchObject({
      sourceIndex: 1,
      questionIndex: 1,
      repeatIndex: 1,
      repeatTotal: 2,
      gapMs: 3000,
    });
  });

  it('shuffles once, numbers questions in played order, and keeps repeats together', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const queue = buildQueue(sentences, {
      repeatCount: 3,
      shuffle: true,
      gapSeconds: 3,
    });
    expect(queue).toHaveLength(6);
    expect(queue[0]?.sentenceId).toBe('b');
    expect(queue[0]?.questionIndex).toBe(0);
    expect(queue[1]?.sentenceId).toBe('b');
    expect(queue[2]?.sentenceId).toBe('b');
    expect(queue[3]?.sentenceId).toBe('a');
    expect(queue[3]?.questionIndex).toBe(1);
  });

  it('uses per-sentence gap and repeat overrides', () => {
    const custom: Sentence[] = [
      { id: 'a', text: 'A', gapSeconds: 8, repeatCount: 2 },
      { id: 'b', text: 'B', speakText: 'bee' },
    ];
    const queue = buildQueue(custom, {
      repeatCount: 1,
      shuffle: false,
      gapSeconds: 3,
    });
    expect(queue.map((item) => item.sentenceId)).toEqual(['a', 'a', 'b']);
    expect(queue[0]?.gapMs).toBe(8000);
    expect(queue[2]).toMatchObject({
      speakText: 'bee',
      text: 'B',
      gapMs: 3000,
    });
  });

  it('uses a short gap for repeated sentences and the configured gap between sentences', () => {
    const [a1, a2, b1] = buildQueue(sentences, {
      repeatCount: 2,
      shuffle: false,
      gapSeconds: 5,
    });
    expect(gapAfterItem(a1 ?? null, a2 ?? null)).toBe(800);
    expect(gapAfterItem(a2 ?? null, b1 ?? null)).toBe(5000);
    expect(gapAfterItem(b1 ?? null, null)).toBe(0);
  });

  it('overrides gaps for answer-writing time', () => {
    const queue = withGapOverride(
      buildQueue(sentences, { repeatCount: 1, shuffle: false, gapSeconds: 3 }),
      20000,
    );
    expect(queue.every((item) => item.gapMs === 20000)).toBe(true);
  });

  it('builds a single item with the original source index and speak text', () => {
    const item = buildSingleItem(
      { id: 'b', text: 'Read this.', speakText: 'Red this.' },
      1,
      4,
    );
    expect(item).toMatchObject({
      sentenceId: 'b',
      sourceIndex: 1,
      questionIndex: 1,
      repeatIndex: 0,
      repeatTotal: 1,
      gapMs: 4000,
      speakText: 'Red this.',
    });
  });
});
