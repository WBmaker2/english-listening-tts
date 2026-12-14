import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildExportBundle,
  clearGeminiKey,
  getStoredGeminiKey,
  loadLessons,
  loadPreferences,
  mergeImportedLessons,
  parseExportBundle,
  saveLessons,
  savePreferences,
  storeGeminiKey,
} from './storage';
import { newLesson, nowIso } from './utils';
import { DEFAULT_PREFERENCES, type Lesson } from '../types';

function makeLesson(id = 'lesson-1', title = '3과 듣기 평가'): Lesson {
  const lesson = newLesson(title);
  return {
    ...lesson,
    id,
    createdAt: nowIso(),
    updatedAt: nowIso(),
    sentences: [
      {
        id: `${id}-sentence-1`,
        text: 'I usually walk to school.',
        translation: '나는 보통 걸어서 학교에 간다.',
        note: '',
      },
    ],
  };
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  clearGeminiKey();
});

describe('lesson storage', () => {
  it('saves and loads lessons', () => {
    const lesson = makeLesson();
    saveLessons([lesson]);
    const loaded = loadLessons();
    expect(loaded.error).toBeUndefined();
    expect(loaded.lessons).toHaveLength(1);
    expect(loaded.lessons[0]?.title).toBe('3과 듣기 평가');
    expect(loaded.lessons[0]?.sentences[0]?.text).toBe('I usually walk to school.');
  });

  it('keeps empty draft sentences and titles so work is not lost', () => {
    const lesson: Lesson = {
      ...makeLesson('draft', ''),
      sentences: [
        {
          id: 'empty-1',
          text: '',
          translation: '',
          note: '',
        },
      ],
    };
    saveLessons([lesson]);
    const loaded = loadLessons();
    expect(loaded.error).toBeUndefined();
    expect(loaded.lessons[0]?.title).toBe('');
    expect(loaded.lessons[0]?.sentences[0]?.text).toBe('');
  });

  it('loads old lessons without answerSeconds using the default', () => {
    const lesson = makeLesson('old-format');
    const settings = lesson.settings as Partial<Lesson['settings']>;
    delete settings.answerSeconds;
    saveLessons([lesson]);
    const loaded = loadLessons();
    expect(loaded.error).toBeUndefined();
    expect(loaded.lessons[0]?.settings.answerSeconds).toBe(0);
  });

  it('fills dialogue defaults for lessons saved before dialogue mode', () => {
    const lesson = makeLesson('old-dialogue');
    const settings = lesson.settings as Partial<Lesson['settings']>;
    delete settings.dialogueMode;
    delete settings.dialogueMaleVoiceId;
    delete settings.dialogueFemaleVoiceId;
    delete settings.dialogueStartSpeaker;
    saveLessons([lesson]);
    const loaded = loadLessons();
    expect(loaded.error).toBeUndefined();
    expect(loaded.lessons[0]?.settings.dialogueMode).toBe(false);
    expect(loaded.lessons[0]?.settings.dialogueMaleVoiceId).toBeNull();
    expect(loaded.lessons[0]?.settings.dialogueFemaleVoiceId).toBeNull();
    expect(loaded.lessons[0]?.settings.dialogueStartSpeaker).toBe('male');
  });

  it('treats an invalid speaker as automatic', () => {
    const lesson = makeLesson('bad-speaker');
    (lesson.sentences[0] as { speaker?: string }).speaker = 'other';
    saveLessons([lesson]);
    const loaded = loadLessons();
    expect(loaded.error).toBeUndefined();
    expect(loaded.lessons[0]?.sentences[0]?.speaker).toBeUndefined();
  });

  it('parses an export bundle and rejects invalid data', () => {
    const bundle = buildExportBundle([makeLesson()]);
    const parsed = parseExportBundle(JSON.stringify(bundle));
    expect(parsed.lessons).toHaveLength(1);
    expect(parsed.app).toBe('english-listening-tts');
    expect(() => parseExportBundle('{"app":"other"}')).toThrow();
    expect(() => parseExportBundle('not json')).toThrow();
  });

  it('renames conflicting lessons instead of overwriting', () => {
    const existing = [makeLesson('same-id', '3과 듣기 평가')];
    const imported = [makeLesson('same-id', '3과 듣기 평가')];
    const merged = mergeImportedLessons(existing, imported, false);
    expect(merged.lessons).toHaveLength(2);
    expect(merged.lessons[1]?.id).not.toBe('same-id');
    expect(merged.lessons[1]?.title).toContain('가져옴');
  });

  it('replaces lessons when requested', () => {
    const existing = [makeLesson('old')];
    const imported = [makeLesson('new')];
    const merged = mergeImportedLessons(existing, imported, true);
    expect(merged.lessons).toHaveLength(1);
    expect(merged.result.replaced).toBe(true);
  });

  it('does not put the API key into the export JSON', () => {
    const bundle = buildExportBundle([makeLesson()]);
    const text = JSON.stringify(bundle);
    expect(text).not.toContain('AIza');
    expect(text.toLowerCase()).not.toContain('apikey');
  });

  it('round-trips dialogue settings and speaker through export JSON', () => {
    const lesson = makeLesson('dialogue');
    lesson.settings = {
      ...lesson.settings,
      dialogueMode: true,
      dialogueMaleVoiceId: 'browser:male',
      dialogueFemaleVoiceId: 'browser:female',
      dialogueStartSpeaker: 'female',
    };
    lesson.sentences[0] = { ...lesson.sentences[0]!, speaker: 'male' };
    const parsed = parseExportBundle(
      JSON.stringify(buildExportBundle([lesson])),
    );
    expect(parsed.lessons[0]?.settings.dialogueMode).toBe(true);
    expect(parsed.lessons[0]?.settings.dialogueStartSpeaker).toBe('female');
    expect(parsed.lessons[0]?.sentences[0]?.speaker).toBe('male');
  });
});

describe('preferences storage', () => {
  it('fills v0.3 defaults for older saved preferences', () => {
    localStorage.setItem(
      'elt.preferences.v1',
      JSON.stringify({ theme: 'dark', engineMode: 'gemini' }),
    );
    const preferences = loadPreferences();
    expect(preferences.theme).toBe('dark');
    expect(preferences.engineMode).toBe('gemini');
    expect(preferences.lessonSort).toBe('recent');
    expect(preferences.playerTextScale).toBe('normal');
  });

  it('normalizes invalid sort and text scale values', () => {
    localStorage.setItem(
      'elt.preferences.v1',
      JSON.stringify({ lessonSort: 'unknown', playerTextScale: 'huge' }),
    );
    const preferences = loadPreferences();
    expect(preferences.lessonSort).toBe(DEFAULT_PREFERENCES.lessonSort);
    expect(preferences.playerTextScale).toBe(
      DEFAULT_PREFERENCES.playerTextScale,
    );
  });

  it('saves and loads the new preferences', () => {
    savePreferences({
      ...DEFAULT_PREFERENCES,
      lessonSort: 'title',
      playerTextScale: 'xlarge',
    });
    const preferences = loadPreferences();
    expect(preferences.lessonSort).toBe('title');
    expect(preferences.playerTextScale).toBe('xlarge');
  });
});

describe('Gemini key storage', () => {
  it('remembers a key in localStorage when requested', () => {
    storeGeminiKey('test-key-123', true);
    expect(getStoredGeminiKey()).toBe('test-key-123');
    expect(localStorage.getItem('elt.geminiApiKey')).toBe('test-key-123');
    expect(sessionStorage.getItem('elt.geminiApiKey')).toBeNull();
  });

  it('uses sessionStorage when not remembering', () => {
    storeGeminiKey('session-key', false);
    expect(getStoredGeminiKey()).toBe('session-key');
    expect(sessionStorage.getItem('elt.geminiApiKey')).toBe('session-key');
    expect(localStorage.getItem('elt.geminiApiKey')).toBeNull();
  });

  it('clears both storages', () => {
    storeGeminiKey('local-key', true);
    clearGeminiKey();
    expect(getStoredGeminiKey()).toBeNull();
  });
});
