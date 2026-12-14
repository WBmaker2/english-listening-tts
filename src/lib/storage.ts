import type {
  ExportBundle,
  ImportResult,
  Lesson,
  Preferences,
} from '../types';
import { DEFAULT_PREFERENCES, GEMINI_MODELS } from '../types';
import {
  exportBundleSchema,
  lessonSchema,
  lessonStoreSchema,
} from './schema';
import { cloneLesson, createId, nowIso } from './utils';
const LESSONS_KEY = 'elt.lessons.v1';
const PREFERENCES_KEY = 'elt.preferences.v1';
const GEMINI_KEY = 'elt.geminiApiKey';

function readStorage(storage: Storage, key: string): string | null {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(storage: Storage, key: string, value: string): void {
  storage.setItem(key, value);
}

export type LoadLessonsResult = {
  lessons: Lesson[];
  error?: string;
};

export function loadLessons(): LoadLessonsResult {
  const raw = readStorage(localStorage, LESSONS_KEY);
  if (!raw) return { lessons: [] };
  try {
    const parsed = JSON.parse(raw) as unknown;
    const result = lessonStoreSchema.safeParse(parsed);
    if (!result.success) {
      const rawLessons =
        parsed &&
        typeof parsed === 'object' &&
        Array.isArray((parsed as { lessons?: unknown }).lessons)
          ? ((parsed as { lessons: unknown[] }).lessons)
          : [];
      const salvaged: Lesson[] = [];
      for (const rawLesson of rawLessons) {
        const candidate = lessonSchema.safeParse(rawLesson);
        if (candidate.success) salvaged.push(candidate.data);
      }
      if (salvaged.length > 0) {
        return {
          lessons: salvaged,
          error: '일부 문장 세트를 읽지 못해 건너뛰었습니다. JSON 백업을 확인해 주세요.',
        };
      }
      return {
        lessons: [],
        error: '저장된 문장 세트를 읽지 못했습니다. JSON 백업이 있으면 가져와 주세요.',
      };
    }
    return { lessons: result.data.lessons };
  } catch {
    return {
      lessons: [],
      error: '저장된 문장 세트를 읽지 못했습니다. JSON 백업이 있으면 가져와 주세요.',
    };
  }
}

export function saveLessons(lessons: Lesson[]): void {
  writeStorage(
    localStorage,
    LESSONS_KEY,
    JSON.stringify({ schemaVersion: 1, lessons }),
  );
}

export function loadPreferences(): Preferences {
  const raw = readStorage(localStorage, PREFERENCES_KEY);
  if (!raw) return { ...DEFAULT_PREFERENCES };
  try {
    const parsed = JSON.parse(raw) as Partial<Preferences>;
    const model = GEMINI_MODELS.some((item) => item.id === parsed.geminiModel)
      ? parsed.geminiModel!
      : DEFAULT_PREFERENCES.geminiModel;
    return {
      ...DEFAULT_PREFERENCES,
      ...parsed,
      defaults: {
        ...DEFAULT_PREFERENCES.defaults,
        ...(parsed.defaults ?? {}),
      },
      geminiModel: model,
      theme:
        parsed.theme === 'light' || parsed.theme === 'dark'
          ? parsed.theme
          : 'system',
      engineMode:
        parsed.engineMode === 'gemini' || parsed.engineMode === 'auto'
          ? parsed.engineMode
          : 'browser',
      lessonSort:
        parsed.lessonSort === 'title' || parsed.lessonSort === 'created'
          ? parsed.lessonSort
          : 'recent',
      playerTextScale:
        parsed.playerTextScale === 'large' || parsed.playerTextScale === 'xlarge'
          ? parsed.playerTextScale
          : 'normal',
    };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function savePreferences(preferences: Preferences): void {
  writeStorage(localStorage, PREFERENCES_KEY, JSON.stringify(preferences));
}

export function getStoredGeminiKey(): string | null {
  const sessionKey = readStorage(sessionStorage, GEMINI_KEY);
  if (sessionKey) return sessionKey;
  const localKey = readStorage(localStorage, GEMINI_KEY);
  return localKey || null;
}

export function storeGeminiKey(key: string, remember: boolean): void {
  const trimmed = key.trim();
  if (remember) {
    writeStorage(localStorage, GEMINI_KEY, trimmed);
    try {
      sessionStorage.removeItem(GEMINI_KEY);
    } catch {
      // ignore
    }
  } else {
    writeStorage(sessionStorage, GEMINI_KEY, trimmed);
    try {
      localStorage.removeItem(GEMINI_KEY);
    } catch {
      // ignore
    }
  }
}

export function clearGeminiKey(): void {
  try {
    sessionStorage.removeItem(GEMINI_KEY);
  } catch {
    // ignore
  }
  try {
    localStorage.removeItem(GEMINI_KEY);
  } catch {
    // ignore
  }
}

export function parseExportBundle(text: string): ExportBundle {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('JSON 파일을 읽지 못했습니다. 파일이 손상되지 않았는지 확인해 주세요.');
  }
  const result = exportBundleSchema.safeParse(parsed);
  if (!result.success) {
    const issue = result.error.issues[0];
    const path = issue?.path.join('.') ?? '';
    throw new Error(
      `가져오기 파일 형식이 올바르지 않습니다.${path ? ` (${path})` : ''} ${
        issue?.message ?? ''
      }`.trim(),
    );
  }
  return result.data;
}

export function mergeImportedLessons(
  existing: Lesson[],
  imported: Lesson[],
  replace: boolean,
): { lessons: Lesson[]; result: ImportResult } {
  const existingIds = new Set(existing.map((lesson) => lesson.id));
  const existingTitles = new Set(existing.map((lesson) => lesson.title));
  const prepared = imported.map((lesson) => {
    const baseTitle = lesson.title.trim() || '제목 없는 세트';
    const shouldRename =
      existingIds.has(lesson.id) || existingTitles.has(baseTitle);
    const copy: Lesson = {
      ...lesson,
      id: shouldRename ? createId() : lesson.id,
      title: shouldRename ? `${baseTitle} (가져옴)` : baseTitle,
      updatedAt: nowIso(),
      sentences: lesson.sentences.map((sentence) => ({
        ...sentence,
        id: createId(),
      })),
    };
    return copy;
  });

  const lessons = replace ? prepared : [...existing, ...prepared];
  const sentenceCount = prepared.reduce(
    (total, lesson) => total + lesson.sentences.length,
    0,
  );
  return {
    lessons,
    result: {
      lessons: prepared,
      count: prepared.length,
      sentenceCount,
      replaced: replace,
    },
  };
}

export function buildExportBundle(lessons: Lesson[]): ExportBundle {
  return {
    app: 'english-listening-tts',
    schemaVersion: 1,
    exportedAt: nowIso(),
    lessons,
  };
}

export function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export async function readTextFile(file: File): Promise<string> {
  return file.text();
}

export function cloneLessonWithNewIds(lesson: Lesson): Lesson {
  return cloneLesson(lesson);
}
