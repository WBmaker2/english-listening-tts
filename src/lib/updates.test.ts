import { describe, expect, it } from 'vitest';
import { parseUpdateLog } from './updates';

describe('parseUpdateLog', () => {
  it('parses date sections and bullets, newest first', () => {
    const markdown = `# 업데이트 내역

## 2026-12-09

- 첫 번째 변경
- 두 번째 변경

## 2026-12-10

- 최신 변경
  이어지는 설명
`;
    const sections = parseUpdateLog(markdown);
    expect(sections).toHaveLength(2);
    expect(sections[0]?.date).toBe('2026-12-10');
    expect(sections[0]?.items).toEqual(['최신 변경 이어지는 설명']);
    expect(sections[1]?.date).toBe('2026-12-09');
    expect(sections[1]?.items).toHaveLength(2);
  });

  it('ignores a file with no date sections', () => {
    expect(parseUpdateLog('# 제목\n\n- 목록')).toEqual([]);
  });
});
