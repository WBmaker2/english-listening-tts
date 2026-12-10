import { describe, expect, it, vi } from 'vitest';
import { buildQueue, buildSingleItem, gapAfterItem } from './queue';
import type { Sentence } from '../types';

const sentences: Sentence[] = [
  { id: 'a', text: 'First sentence.' },
  { id: 'b', text: 'Second sentence.' },
  { id: 'c', text: '   ' },
];

describe('queue building', () => {
  it('repeats each sentence consecutively and skips empty rows', () => {
    const queue = buildQueue(sentences, { repeatCount: 2, shuffle: false });
    expect(queue).toHaveLength(4);
    expect(queue.map((item) => item.sentenceId)).toEqual(['a', 'a', 'b', 'b']);
    expect(queue[0]).toMatchObject({
      sourceIndex: 0,
      repeatIndex: 0,
      repeatTotal: 2,
    });
    expect(queue[3]).toMatchObject({
      sourceIndex: 1,
      repeatIndex: 1,
      repeatTotal: 2,
    });
  });

  it('shuffles once but keeps repeats together', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const queue = buildQueue(sentences, { repeatCount: 3, shuffle: true });
    expect(queue).toHaveLength(6);
    expect(queue[0]?.sentenceId).toBe('b');
    expect(queue[1]?.sentenceId).toBe('b');
    expect(queue[2]?.sentenceId).toBe('b');
    expect(queue[3]?.sentenceId).toBe('a');
    expect(queue[4]?.sentenceId).toBe('a');
    expect(queue[5]?.sentenceId).toBe('a');
  });

  it('uses a short gap for repeated sentences and the configured gap between sentences', () => {
    const [a1, a2, b1] = buildQueue(sentences, {
      repeatCount: 2,
      shuffle: false,
    });
    expect(gapAfterItem(a1 ?? null, a2 ?? null, 3)).toBe(800);
    expect(gapAfterItem(a2 ?? null, b1 ?? null, 3)).toBe(3000);
    expect(gapAfterItem(b1 ?? null, null, 3)).toBe(0);
  });

  it('builds a single item with the original source index', () => {
    const item = buildSingleItem(sentences[1]!, 1);
    expect(item).toMatchObject({
      sentenceId: 'b',
      sourceIndex: 1,
      repeatIndex: 0,
      repeatTotal: 1,
    });
  });
});
