import type { Lesson, LessonSettings, Sentence } from '../types';
import { DEFAULT_SETTINGS } from '../types';

export function createId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('ko-KR', {
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatDate(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat('ko-KR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date);
}

export function newSentence(text = ''): Sentence {
  return { id: createId(), text, translation: '', note: '' };
}

export function newLesson(
  title = '새 문장 세트',
  defaults: Partial<LessonSettings> = {},
): Lesson {
  const now = nowIso();
  return {
    id: createId(),
    title,
    description: '',
    createdAt: now,
    updatedAt: now,
    settings: { ...DEFAULT_SETTINGS, ...defaults },
    sentences: [newSentence()],
  };
}

export function sampleLesson(): Lesson {
  const now = nowIso();
  return {
    id: createId(),
    title: '3과 듣기 평가 예시',
    description: '처음 사용할 때 눌러 보는 예시 세트입니다.',
    createdAt: now,
    updatedAt: now,
    settings: { ...DEFAULT_SETTINGS, gapSeconds: 5, rate: 0.9 },
    sentences: [
      {
        id: createId(),
        text: 'I usually walk to school.',
        translation: '나는 보통 걸어서 학교에 간다.',
        note: '',
      },
      {
        id: createId(),
        text: 'How long does it take to get there?',
        translation: '거기까지 가는 데 얼마나 걸리나요?',
        note: '',
      },
      {
        id: createId(),
        text: 'It takes about fifteen minutes.',
        translation: '약 15분 걸립니다.',
        note: '',
      },
    ],
  };
}

export function cloneLesson(lesson: Lesson): Lesson {
  const now = nowIso();
  return {
    ...lesson,
    id: createId(),
    title: `${lesson.title.trim() || '제목 없는 세트'} 복사`,
    createdAt: now,
    updatedAt: now,
    sentences: lesson.sentences.map((sentence) => ({
      ...sentence,
      id: createId(),
    })),
  };
}

export function lessonDisplayTitle(lesson: { title: string }): string {
  return lesson.title.trim() || '제목 없는 세트';
}

export function hashString(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function splitForSpeech(text: string, maxLength = 300): string[] {
  const trimmed = text.trim();
  if (trimmed.length <= maxLength) return trimmed ? [trimmed] : [];

  const parts: string[] = [];
  let current = '';
  const sentences = trimmed.split(/(?<=[.!?])\s+/);

  for (const sentence of sentences) {
    if (!sentence) continue;
    if ((current + ' ' + sentence).trim().length <= maxLength) {
      current = `${current} ${sentence}`.trim();
      continue;
    }
    if (current) parts.push(current);
    if (sentence.length <= maxLength) {
      current = sentence;
      continue;
    }
    let rest = sentence;
    while (rest.length > maxLength) {
      let cut = rest.lastIndexOf(' ', maxLength);
      if (cut < maxLength * 0.5) cut = maxLength;
      parts.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    current = rest;
  }
  if (current) parts.push(current);
  return parts;
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return (
    tag === 'input' ||
    tag === 'textarea' ||
    tag === 'select' ||
    target.isContentEditable
  );
}

export function isButtonTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(target.closest('button, a, [role="button"]'));
}

export function truncate(value: string, length = 80): string {
  if (value.length <= length) return value;
  return `${value.slice(0, length - 1)}…`;
}
