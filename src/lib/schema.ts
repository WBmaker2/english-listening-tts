import { z } from 'zod';

const sentenceSchema = z.object({
  id: z.string().min(1),
  text: z
    .string()
    .transform((value) => value.trim())
    .pipe(z.string().max(500, '문장은 500자 이하여야 합니다')),
  translation: z.string().max(500).optional(),
  note: z.string().max(1000).optional(),
  speakText: z.string().max(500).optional(),
  gapSeconds: z.number().min(1).max(10).optional(),
  repeatCount: z.number().int().min(1).max(3).optional(),
  speaker: z.enum(['male', 'female']).optional().catch(undefined),
});

const settingsSchema = z.object({
  voiceId: z.string().nullable(),
  rate: z.number().min(0.6, '속도는 0.6 이상이어야 합니다').max(1.2, '속도는 1.2 이하여야 합니다'),
  gapSeconds: z.number().min(1, '간격은 1초 이상이어야 합니다').max(10, '간격은 10초 이하여야 합니다'),
  repeatCount: z.number().int().min(1).max(3),
  shuffle: z.boolean(),
  answerSeconds: z.number().int().min(0).max(120).default(0),
  dialogueMode: z.boolean().default(false),
  dialogueMaleVoiceId: z.string().nullable().default(null),
  dialogueFemaleVoiceId: z.string().nullable().default(null),
  dialogueStartSpeaker: z.enum(['male', 'female']).default('male').catch('male'),
});

export const lessonSchema = z.object({
  id: z.string().min(1),
  title: z
    .string()
    .transform((value) => value.trim())
    .pipe(z.string().max(100, '제목은 100자 이하여야 합니다')),
  description: z.string().max(300).optional(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
  settings: settingsSchema,
  sentences: z.array(sentenceSchema).min(0).max(200, '문장은 200개 이하여야 합니다'),
});

export const lessonStoreSchema = z.object({
  schemaVersion: z.literal(1),
  lessons: z.array(lessonSchema).max(50, '문장 세트는 50개 이하여야 합니다'),
});

export const exportBundleSchema = z.object({
  app: z.literal('english-listening-tts'),
  schemaVersion: z.literal(1),
  exportedAt: z.string().min(1),
  lessons: z.array(lessonSchema).max(50),
});

export type LessonInput = z.input<typeof lessonSchema>;
