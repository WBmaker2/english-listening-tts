import type { Sentence } from '../types';

export type ParsedSentenceRow = Omit<Sentence, 'id' | 'speaker'>;

export type SentenceParseResult = {
  rows: ParsedSentenceRow[];
  duplicates: number;
  errors: string[];
};

const HEADER_ALIASES: Record<keyof ParsedSentenceRow, string[]> = {
  text: ['text', 'sentence', 'english', '문장', '영어', '영어문장'],
  translation: ['translation', 'meaning', '뜻', '번역', '우리말', '해석'],
  note: ['note', 'memo', '메모', '비고'],
  speakText: ['speaktext', 'speak', 'tts', 'pronunciation', '발음', '읽기', '발음텍스트'],
  gapSeconds: ['gap', 'gapseconds', '간격', '문장간격'],
  repeatCount: ['repeat', 'repeatcount', '반복', '반복횟수'],
};

function normalizeHeader(value: string): string {
  return value
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[\s_\-.,:()[\]{}]/g, '');
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function parseDelimitedLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      if (quoted && line[index + 1] === '"') {
        current += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
      continue;
    }
    if (char === delimiter && !quoted) {
      cells.push(current);
      current = '';
      continue;
    }
    current += char;
  }
  cells.push(current);
  return cells.map((cell) => cell.trim());
}

function findHeaderIndexes(cells: string[]): Partial<Record<keyof ParsedSentenceRow, number>> | null {
  const normalized = cells.map(normalizeHeader);
  const result: Partial<Record<keyof ParsedSentenceRow, number>> = {};
  let matches = 0;
  for (const [field, aliases] of Object.entries(HEADER_ALIASES) as [
    keyof ParsedSentenceRow,
    string[],
  ][]) {
    const index = normalized.findIndex((cell) => aliases.includes(cell));
    if (index >= 0) {
      result[field] = index;
      matches += 1;
    }
  }
  return result.text !== undefined && matches >= 2 ? result : null;
}

function parseGap(value: string, lineNumber: number, errors: string[]): number | undefined {
  if (!value.trim()) return undefined;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 1 || parsed > 10) {
    errors.push(`${lineNumber}번째 줄: 간격은 1~10초 사이여야 합니다.`);
    return undefined;
  }
  return parsed;
}

function parseRepeat(value: string, lineNumber: number, errors: string[]): number | undefined {
  if (!value.trim()) return undefined;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 3) {
    errors.push(`${lineNumber}번째 줄: 반복은 1~3회 사이여야 합니다.`);
    return undefined;
  }
  return parsed;
}

export function parseSentencePaste(
  raw: string,
  existingSentences: Sentence[] = [],
): SentenceParseResult {
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const errors: string[] = [];
  const rows: ParsedSentenceRow[] = [];
  const seen = new Set(
    existingSentences.map((sentence) => normalizeText(sentence.text)).filter(Boolean),
  );
  let duplicates = 0;

  if (lines.length === 0) {
    return { rows, duplicates, errors };
  }

  const hasTab = lines.some((line) => line.includes('\t'));
  const firstCells = parseDelimitedLine(lines[0]!, hasTab ? '\t' : ',');
  const header = findHeaderIndexes(firstCells);
  const dataLines = header ? lines.slice(1) : lines;
  const delimiter = hasTab ? '\t' : header ? ',' : null;

  for (let index = 0; index < dataLines.length; index += 1) {
    const line = dataLines[index]!;
    const lineNumber = index + (header ? 2 : 1);
    let cells: string[];
    if (delimiter) {
      cells = parseDelimitedLine(line, delimiter);
    } else {
      cells = [line];
    }

    const get = (field: keyof ParsedSentenceRow): string => {
      if (header) {
        const position = header[field];
        return position === undefined ? '' : (cells[position] ?? '');
      }
      if (delimiter === '\t') {
        const positions: Record<keyof ParsedSentenceRow, number> = {
          text: 0,
          translation: 1,
          note: 2,
          speakText: 3,
          gapSeconds: 4,
          repeatCount: 5,
        };
        return cells[positions[field]] ?? '';
      }
      return field === 'text' ? (cells[0] ?? '') : '';
    };

    const text = get('text').trim();
    const speakText = get('speakText').trim();
    if (!text && !speakText) continue;

    const duplicateKey = normalizeText(text);
    if (duplicateKey && seen.has(duplicateKey)) {
      duplicates += 1;
      continue;
    }
    if (duplicateKey) seen.add(duplicateKey);

    rows.push({
      text,
      translation: get('translation').trim() || undefined,
      note: get('note').trim() || undefined,
      speakText: speakText || undefined,
      gapSeconds: parseGap(get('gapSeconds'), lineNumber, errors),
      repeatCount: parseRepeat(get('repeatCount'), lineNumber, errors),
    });
  }

  return { rows, duplicates, errors };
}
