export const GEMINI_MODELS = [
  {
    id: 'gemini-3.8-flash-lite-tts',
    label: 'Gemini 3.8 Flash-Lite TTS',
    hint: '기본 · 빠르고 저렴한 읽어주기용',
  },
  {
    id: 'gemini-3.8-flash-tts',
    label: 'Gemini 3.8 Flash TTS',
    hint: '고품질 · 더 자연스러운 표현',
  },
] as const;

export type GeminiModel = (typeof GEMINI_MODELS)[number]['id'];

export type EngineMode = 'browser' | 'gemini' | 'auto';
export type Theme = 'system' | 'light' | 'dark';
export type LessonSort = 'recent' | 'title' | 'created';
export type PlayerTextScale = 'normal' | 'large' | 'xlarge';
export type Speaker = 'male' | 'female';
export type DialogueStartSpeaker = Speaker;

export const APP_VERSION = '0.4.0';

export type LessonSettings = {
  voiceId: string | null;
  rate: number;
  gapSeconds: number;
  repeatCount: number;
  shuffle: boolean;
  answerSeconds: number;
  dialogueMode: boolean;
  dialogueMaleVoiceId: string | null;
  dialogueFemaleVoiceId: string | null;
  dialogueStartSpeaker: DialogueStartSpeaker;
};

export type Sentence = {
  id: string;
  text: string;
  translation?: string;
  note?: string;
  speakText?: string;
  gapSeconds?: number;
  repeatCount?: number;
  speaker?: Speaker;
};

export type Lesson = {
  id: string;
  title: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
  settings: LessonSettings;
  sentences: Sentence[];
};

export type PlaybackDefaults = {
  rate: number;
  gapSeconds: number;
  repeatCount: number;
};

export type Preferences = {
  theme: Theme;
  lastLessonId: string | null;
  engineMode: EngineMode;
  geminiModel: GeminiModel;
  geminiVoice: string;
  geminiRemember: boolean;
  lessonSort: LessonSort;
  playerTextScale: PlayerTextScale;
  defaults: PlaybackDefaults;
};

export type ExportBundle = {
  app: 'english-listening-tts';
  schemaVersion: 1;
  exportedAt: string;
  lessons: Lesson[];
};

export type ImportResult = {
  lessons: Lesson[];
  count: number;
  sentenceCount: number;
  replaced: boolean;
};

export const DEFAULT_SETTINGS: LessonSettings = {
  voiceId: null,
  rate: 0.9,
  gapSeconds: 3,
  repeatCount: 1,
  shuffle: false,
  answerSeconds: 0,
  dialogueMode: false,
  dialogueMaleVoiceId: null,
  dialogueFemaleVoiceId: null,
  dialogueStartSpeaker: 'male',
};

export const DEFAULT_PREFERENCES: Preferences = {
  theme: 'system',
  lastLessonId: null,
  engineMode: 'browser',
  geminiModel: 'gemini-3.8-flash-lite-tts',
  geminiVoice: 'gemini:Kore',
  geminiRemember: false,
  lessonSort: 'recent',
  playerTextScale: 'normal',
  defaults: {
    rate: 0.9,
    gapSeconds: 3,
    repeatCount: 1,
  },
};
