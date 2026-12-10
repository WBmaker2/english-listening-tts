import { describe, expect, it } from 'vitest';
import { parseSentencePaste } from './sentenceImport';

describe('parseSentencePaste', () => {
  it('parses one sentence per line and skips duplicates', () => {
    const result = parseSentencePaste(
      'I usually walk to school.\n\nI usually walk to school.\nHow long does it take?',
      [{ id: 'existing', text: 'I usually walk to school.' }],
    );
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]?.text).toBe('How long does it take?');
    expect(result.duplicates).toBe(2);
  });

  it('parses tab-separated columns without a header', () => {
    const result = parseSentencePaste(
      'I read the book.\t나는 그 책을 읽었다.\t과거형 주의\tI red the book.\t8\t2',
    );
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toMatchObject({
      text: 'I read the book.',
      translation: '나는 그 책을 읽었다.',
      note: '과거형 주의',
      speakText: 'I red the book.',
      gapSeconds: 8,
      repeatCount: 2,
    });
  });

  it('maps columns by CSV header', () => {
    const result = parseSentencePaste(
      'text,translation,speakText,gap,repeat\nHello,안녕,헬로,5,3',
    );
    expect(result.rows[0]).toMatchObject({
      text: 'Hello',
      translation: '안녕',
      speakText: '헬로',
      gapSeconds: 5,
      repeatCount: 3,
    });
  });

  it('reports invalid gap and repeat values', () => {
    const result = parseSentencePaste('Hello\t안녕\t\t\t99\t9');
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]?.gapSeconds).toBeUndefined();
    expect(result.rows[0]?.repeatCount).toBeUndefined();
    expect(result.errors).toHaveLength(2);
  });

  it('treats a comma-containing sentence as plain text without a header', () => {
    const result = parseSentencePaste('Hello, everyone. How are you?');
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]?.text).toBe('Hello, everyone. How are you?');
  });
});
