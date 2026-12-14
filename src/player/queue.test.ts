import { describe, expect, it, vi } from 'vitest';
import {
  buildQueue,
  buildSingleItem,
  buildSpeakerAssignments,
  gapAfterItem,
  withGapOverride,
} from './queue';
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
      'female',
    );
    expect(item).toMatchObject({
      sentenceId: 'b',
      sourceIndex: 1,
      questionIndex: 1,
      repeatIndex: 0,
      repeatTotal: 1,
      gapMs: 4000,
      speakText: 'Red this.',
      speaker: 'female',
    });
  });
});

describe('dialogue speaker assignment', () => {
  const turns: Sentence[] = [
    { id: 'a', text: 'How are you? I am fine.' },
    { id: 'b', text: 'I am fine too.' },
    { id: 'c', text: 'Good.' },
  ];
  const dialogue = {
    repeatCount: 1,
    shuffle: false,
    gapSeconds: 3,
    dialogueMode: true,
    dialogueStartSpeaker: 'male' as const,
  };

  it('alternates by line, not by punctuation', () => {
    const queue = buildQueue(turns, dialogue);
    expect(queue.map((item) => item.speaker)).toEqual([
      'male',
      'female',
      'male',
    ]);
    expect(queue[0]?.text).toBe('How are you? I am fine.');
  });

  it('starts with the configured speaker', () => {
    const queue = buildQueue(turns, {
      ...dialogue,
      dialogueStartSpeaker: 'female',
    });
    expect(queue.map((item) => item.speaker)).toEqual([
      'female',
      'male',
      'female',
    ]);
  });

  it('honours explicit speakers and continues from them', () => {
    const custom: Sentence[] = [
      { id: 'a', text: 'A' },
      { id: 'b', text: 'B', speaker: 'female' },
      { id: 'c', text: 'C' },
    ];
    const queue = buildQueue(custom, dialogue);
    expect(queue.map((item) => item.speaker)).toEqual([
      'male',
      'female',
      'male',
    ]);
  });

  it('skips empty lines without breaking the turn order', () => {
    const custom: Sentence[] = [
      { id: 'a', text: 'A' },
      { id: 'empty', text: '   ' },
      { id: 'b', text: 'B' },
    ];
    const assignments = buildSpeakerAssignments(custom, dialogue);
    expect(assignments.get('a')).toBe('male');
    expect(assignments.has('empty')).toBe(false);
    expect(assignments.get('b')).toBe('female');
  });

  it('repeats the same speaker and ignores shuffle in dialogue mode', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const custom: Sentence[] = [
      { id: 'a', text: 'A' },
      { id: 'b', text: 'B' },
      { id: 'c', text: 'C' },
    ];
    const queue = buildQueue(custom, {
      ...dialogue,
      repeatCount: 2,
      shuffle: true,
    });
    expect(queue.map((item) => item.sentenceId)).toEqual([
      'a',
      'a',
      'b',
      'b',
      'c',
      'c',
    ]);
    expect(queue.map((item) => item.speaker)).toEqual([
      'male',
      'male',
      'female',
      'female',
      'male',
      'male',
    ]);
  });

  it('keeps speaker assignment off when dialogue mode is disabled', () => {
    const queue = buildQueue(turns, {
      ...dialogue,
      dialogueMode: false,
    });
    expect(queue.every((item) => item.speaker === null)).toBe(true);
  });
});
