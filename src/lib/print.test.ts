import { describe, expect, it } from 'vitest';
import { buildAnswerSheetHtml } from './print';
import type { Lesson } from '../types';
import { DEFAULT_SETTINGS } from '../types';

const lesson: Lesson = {
  id: 'lesson',
  title: '3과 <듣기> 평가',
  createdAt: '2026-12-10T00:00:00.000Z',
  updatedAt: '2026-12-10T00:00:00.000Z',
  settings: { ...DEFAULT_SETTINGS },
  sentences: [
    {
      id: 's1',
      text: 'I usually walk to school.',
      translation: '나는 보통 걸어서 학교에 간다.',
    },
  ],
};

describe('buildAnswerSheetHtml', () => {
  it('includes the student sheet and teacher answer key, escaping HTML', () => {
    const html = buildAnswerSheetHtml(lesson);
    expect(html).toContain('3과 &lt;듣기&gt; 평가');
    expect(html).toContain('듣기 평가 답안지');
    expect(html).toContain('교사용 정답');
    expect(html).toContain('I usually walk to school.');
    expect(html).toContain('나는 보통 걸어서 학교에 간다.');
    expect(html).not.toContain('3과 <듣기> 평가');
  });
});
