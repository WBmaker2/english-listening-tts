// @refresh reset
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type {
  ImportResult,
  Lesson,
  Preferences,
  Sentence,
  Theme,
} from '../types';
import {
  buildExportBundle,
  clearGeminiKey,
  downloadJson,
  getStoredGeminiKey,
  loadLessons,
  loadPreferences,
  mergeImportedLessons,
  parseExportBundle,
  readTextFile,
  saveLessons,
  savePreferences,
  storeGeminiKey,
} from '../lib/storage';
import { cloneLesson, newLesson, nowIso, sampleLesson } from '../lib/utils';
import { TtsRouter } from '../tts';

export type ToastKind = 'info' | 'success' | 'error';
export type ToastAction = {
  label: string;
  onSelect: () => void;
};
export type ToastState = {
  id: number;
  message: string;
  kind: ToastKind;
  actionLabel?: string;
  onAction?: () => void;
};
export type SaveStatus = 'saved' | 'saving' | 'error';

type UndoEntry =
  | {
      kind: 'lesson';
      lesson: Lesson;
      index: number;
    }
  | {
      kind: 'sentence';
      lessonId: string;
      sentence: Sentence;
      index: number;
    }
  | {
      kind: 'all';
      lessons: Lesson[];
    };

type AppStoreValue = {
  lessons: Lesson[];
  preferences: Preferences;
  saveStatus: SaveStatus;
  apiKey: string | null;
  engine: TtsRouter;
  toast: ToastState | null;
  settingsOpen: boolean;
  updatesOpen: boolean;
  helpOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  setUpdatesOpen: (open: boolean) => void;
  setHelpOpen: (open: boolean) => void;
  showToast: (message: string, kind?: ToastKind, action?: ToastAction) => void;
  createLesson: () => Lesson;
  createSampleLesson: () => Lesson;
  updateLesson: (
    id: string,
    patch: Partial<Lesson> | ((lesson: Lesson) => Lesson),
  ) => void;
  deleteLesson: (id: string) => void;
  deleteSentence: (lessonId: string, sentenceId: string) => void;
  undoLastDelete: () => void;
  duplicateLesson: (id: string) => Lesson | null;
  importFile: (file: File, replace: boolean) => Promise<ImportResult>;
  exportLessons: (lessonId?: string) => void;
  updatePreferences: (patch: Partial<Preferences>) => void;
  saveGeminiKey: (key: string, remember: boolean) => void;
  deleteGeminiKey: () => void;
  deleteAllLessons: () => void;
};

const AppStoreContext = createContext<AppStoreValue | null>(null);

function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  if (theme === 'system') {
    delete root.dataset.theme;
  } else {
    root.dataset.theme = theme;
  }
}

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const [initial] = useState(() => loadLessons());
  const [lessons, setLessons] = useState<Lesson[]>(initial.lessons);
  const [preferences, setPreferences] = useState<Preferences>(() => loadPreferences());
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [apiKey, setApiKey] = useState<string | null>(() => getStoredGeminiKey());
  const [toast, setToast] = useState<ToastState | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [updatesOpen, setUpdatesOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const toastTimer = useRef<number | null>(null);
  const undoStack = useRef<UndoEntry[]>([]);
  const didMount = useRef(false);
  const apiKeyRef = useRef(apiKey);
  const modelRef = useRef(preferences.geminiModel);

  useEffect(() => {
    apiKeyRef.current = apiKey;
  }, [apiKey]);

  useEffect(() => {
    modelRef.current = preferences.geminiModel;
  }, [preferences.geminiModel]);

  useEffect(() => {
    applyTheme(preferences.theme);
    savePreferences(preferences);
  }, [preferences]);

  const clearToastTimer = useCallback(() => {
    if (toastTimer.current !== null) {
      window.clearTimeout(toastTimer.current);
      toastTimer.current = null;
    }
  }, []);

  const showToast = useCallback(
    (message: string, kind: ToastKind = 'info', action?: ToastAction) => {
      clearToastTimer();
      setToast({
        id: Date.now(),
        message,
        kind,
        actionLabel: action?.label,
        onAction: action
          ? () => {
              setToast(null);
              clearToastTimer();
              action.onSelect();
            }
          : undefined,
      });
      toastTimer.current = window.setTimeout(
        () => {
          setToast(null);
          toastTimer.current = null;
        },
        action ? 8000 : 4200,
      );
    },
    [clearToastTimer],
  );

  const pushUndo = useCallback((entry: UndoEntry) => {
    undoStack.current.push(entry);
    if (undoStack.current.length > 20) {
      undoStack.current.shift();
    }
  }, []);

  const undoLastDelete = useCallback(() => {
    const entry = undoStack.current.pop();
    if (!entry) return;

    if (entry.kind === 'lesson') {
      setLessons((prev) => {
        if (prev.some((lesson) => lesson.id === entry.lesson.id)) return prev;
        const next = [...prev];
        next.splice(Math.min(entry.index, next.length), 0, entry.lesson);
        return next;
      });
    } else if (entry.kind === 'sentence') {
      setLessons((prev) =>
        prev.map((lesson) => {
          if (lesson.id !== entry.lessonId) return lesson;
          if (lesson.sentences.some((sentence) => sentence.id === entry.sentence.id)) {
            return lesson;
          }
          const sentences = [...lesson.sentences];
          sentences.splice(Math.min(entry.index, sentences.length), 0, entry.sentence);
          return { ...lesson, sentences, updatedAt: nowIso() };
        }),
      );
    } else {
      setLessons((prev) => {
        const existing = new Set(prev.map((lesson) => lesson.id));
        const restored = entry.lessons.filter((lesson) => !existing.has(lesson.id));
        return [...restored, ...prev];
      });
    }

    showToast('삭제를 되돌렸습니다.', 'success');
  }, [showToast]);

  useEffect(() => {
    if (initial.error) {
      showToast(initial.error, 'error');
    }
    return () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    };
  }, [initial.error, showToast]);

  useEffect(() => {
    if (!didMount.current) {
      didMount.current = true;
      return;
    }
    setSaveStatus('saving');
    const timer = window.setTimeout(() => {
      try {
        saveLessons(lessons);
        setSaveStatus('saved');
      } catch {
        setSaveStatus('error');
        showToast(
          '자료를 브라우저에 저장하지 못했습니다. JSON으로 백업해 주세요.',
          'error',
        );
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [lessons, showToast]);

  const engine = useMemo(
    () =>
      new TtsRouter({
        getApiKey: () => apiKeyRef.current,
        getModel: () => modelRef.current,
        onNotice: (message) => showToast(message, 'info'),
      }),
    [showToast],
  );

  const createLesson = useCallback((): Lesson => {
    const lesson = newLesson('새 문장 세트', preferences.defaults);
    setLessons((prev) => [lesson, ...prev]);
    setPreferences((prev) => ({ ...prev, lastLessonId: lesson.id }));
    return lesson;
  }, [preferences.defaults]);

  const createSampleLesson = useCallback((): Lesson => {
    const lesson = sampleLesson();
    setLessons((prev) => [lesson, ...prev]);
    setPreferences((prev) => ({ ...prev, lastLessonId: lesson.id }));
    return lesson;
  }, []);

  const updateLesson = useCallback(
    (id: string, patch: Partial<Lesson> | ((lesson: Lesson) => Lesson)) => {
      setLessons((prev) =>
        prev.map((lesson) => {
          if (lesson.id !== id) return lesson;
          if (typeof patch === 'function') {
            return { ...patch(lesson), updatedAt: nowIso() };
          }
          return { ...lesson, ...patch, updatedAt: nowIso() };
        }),
      );
    },
    [],
  );

  const deleteLesson = useCallback(
    (id: string) => {
      const index = lessons.findIndex((lesson) => lesson.id === id);
      if (index < 0) return;
      const target = lessons[index]!;
      pushUndo({ kind: 'lesson', lesson: target, index });
      setLessons((prev) => prev.filter((lesson) => lesson.id !== id));
      setPreferences((prev) =>
        prev.lastLessonId === id ? { ...prev, lastLessonId: null } : prev,
      );
      showToast('문장 세트를 삭제했습니다.', 'success', {
        label: '실행 취소',
        onSelect: undoLastDelete,
      });
    },
    [lessons, pushUndo, showToast, undoLastDelete],
  );

  const deleteSentence = useCallback(
    (lessonId: string, sentenceId: string) => {
      const lesson = lessons.find((item) => item.id === lessonId);
      const index =
        lesson?.sentences.findIndex((sentence) => sentence.id === sentenceId) ?? -1;
      if (!lesson || index < 0) return;
      const target = lesson.sentences[index]!;
      pushUndo({ kind: 'sentence', lessonId, sentence: target, index });
      setLessons((prev) =>
        prev.map((item) =>
          item.id === lessonId
            ? {
                ...item,
                sentences: item.sentences.filter(
                  (sentence) => sentence.id !== sentenceId,
                ),
                updatedAt: nowIso(),
              }
            : item,
        ),
      );
      showToast('문장을 삭제했습니다.', 'success', {
        label: '실행 취소',
        onSelect: undoLastDelete,
      });
    },
    [lessons, pushUndo, showToast, undoLastDelete],
  );

  const duplicateLesson = useCallback(
    (id: string): Lesson | null => {
      const source = lessons.find((lesson) => lesson.id === id);
      if (!source) return null;
      const copy = cloneLesson(source);
      setLessons((prev) => [copy, ...prev]);
      showToast('문장 세트를 복제했습니다.', 'success');
      return copy;
    },
    [lessons, showToast],
  );

  const importFile = useCallback(
    async (file: File, replace: boolean): Promise<ImportResult> => {
      const text = await readTextFile(file);
      const bundle = parseExportBundle(text);
      const merged = mergeImportedLessons(lessons, bundle.lessons, replace);
      setLessons(merged.lessons);
      showToast(
        `${merged.result.count}개 세트, ${merged.result.sentenceCount}문장을 가져왔습니다.`,
        'success',
      );
      return merged.result;
    },
    [lessons, showToast],
  );

  const exportLessons = useCallback(
    (lessonId?: string) => {
      const selected = lessonId
        ? lessons.filter((lesson) => lesson.id === lessonId)
        : lessons;
      if (selected.length === 0) {
        showToast('내보낼 문장 세트가 없습니다.', 'error');
        return;
      }
      const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const name = lessonId
        ? `listening-${selected[0]?.title.replace(/[^\w가-힣-]+/g, '-') ?? 'lesson'}-${date}.json`
        : `listening-${date}.json`;
      downloadJson(name, buildExportBundle(selected));
      showToast('JSON 파일로 내보냈습니다.', 'success');
    },
    [lessons, showToast],
  );

  const updatePreferences = useCallback((patch: Partial<Preferences>) => {
    if (patch.geminiModel) modelRef.current = patch.geminiModel;
    setPreferences((prev) => ({
      ...prev,
      ...patch,
      defaults: {
        ...prev.defaults,
        ...(patch.defaults ?? {}),
      },
    }));
  }, []);

  const saveGeminiKey = useCallback(
    (key: string, remember: boolean) => {
      const trimmed = key.trim();
      if (!trimmed) {
        clearGeminiKey();
        apiKeyRef.current = null;
        setApiKey(null);
        setPreferences((prev) => ({ ...prev, geminiRemember: false }));
        showToast('Gemini API 키를 삭제했습니다.', 'success');
        return;
      }
      storeGeminiKey(trimmed, remember);
      apiKeyRef.current = trimmed;
      setApiKey(trimmed);
      setPreferences((prev) => ({
        ...prev,
        geminiRemember: remember,
      }));
      showToast('Gemini API 키를 저장했습니다.', 'success');
    },
    [showToast],
  );

  const deleteGeminiKey = useCallback(() => {
    clearGeminiKey();
    apiKeyRef.current = null;
    setApiKey(null);
    setPreferences((prev) => ({ ...prev, geminiRemember: false }));
    showToast('Gemini API 키를 삭제했습니다.', 'success');
  }, [showToast]);

  const deleteAllLessons = useCallback(() => {
    if (lessons.length === 0) return;
    pushUndo({ kind: 'all', lessons });
    setLessons([]);
    setPreferences((prev) => ({ ...prev, lastLessonId: null }));
    showToast('모든 문장 세트를 삭제했습니다.', 'success', {
      label: '실행 취소',
      onSelect: undoLastDelete,
    });
  }, [lessons, pushUndo, showToast, undoLastDelete]);

  const value: AppStoreValue = {
    lessons,
    preferences,
    saveStatus,
    apiKey,
    engine,
    toast,
    settingsOpen,
    updatesOpen,
    helpOpen,
    setSettingsOpen,
    setUpdatesOpen,
    setHelpOpen,
    showToast,
    createLesson,
    createSampleLesson,
    updateLesson,
    deleteLesson,
    deleteSentence,
    undoLastDelete,
    duplicateLesson,
    importFile,
    exportLessons,
    updatePreferences,
    saveGeminiKey,
    deleteGeminiKey,
    deleteAllLessons,
  };

  return (
    <AppStoreContext.Provider value={value}>{children}</AppStoreContext.Provider>
  );
}

export function useAppStore(): AppStoreValue {
  const context = useContext(AppStoreContext);
  if (!context) {
    throw new Error('useAppStore는 AppStoreProvider 안에서 사용해야 합니다.');
  }
  return context;
}
