import type { SpeakOptions, TtsEngine, TtsVoice } from './types';
import { clamp, hashString } from '../lib/utils';
import { getCachedAudio, putCachedAudio } from './audioCache';

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const STYLE =
  'Clear, natural American English for English learners. Pronounce each word precisely. Calm, steady pace.';

type GeminiVoiceSeed = {
  name: string;
  description: string;
  gender?: 'female' | 'male' | 'neutral';
};

const GEMINI_VOICES: GeminiVoiceSeed[] = [
  { name: 'Kore', description: '단단하고 또렷함 · 기본 추천', gender: 'female' },
  { name: 'Aoede', description: '산뜻하고 가벼움 · 짧은 대화문', gender: 'female' },
  { name: 'Charon', description: '정보 전달형 · 설명문', gender: 'male' },
  { name: 'Puck', description: '밝고 활기참 · 활동 도입', gender: 'male' },
  { name: 'Sulafat', description: '따뜻함 · 격려하는 문장', gender: 'female' },
  { name: 'Achird', description: '친근함 · 일상 대화' },
  { name: 'Zephyr', description: '밝고 경쾌함', gender: 'female' },
  { name: 'Fenrir', description: '흥미진진함', gender: 'male' },
  { name: 'Leda', description: '젊고 생기 있음', gender: 'female' },
  { name: 'Orus', description: '단단한 발성', gender: 'male' },
  { name: 'Callirrhoe', description: '편안한 말투', gender: 'female' },
  { name: 'Autonoe', description: '밝은 발성', gender: 'female' },
  { name: 'Enceladus', description: '숨결 섞인 부드러움', gender: 'male' },
  { name: 'Iapetus', description: '또렷한 발성', gender: 'male' },
  { name: 'Umbriel', description: '편안한 말투', gender: 'male' },
  { name: 'Algieba', description: '매끄러운 발성', gender: 'male' },
  { name: 'Despina', description: '매끄러운 발성', gender: 'female' },
  { name: 'Erinome', description: '또렷한 발성', gender: 'female' },
  { name: 'Algenib', description: '거친 듯한 발성', gender: 'male' },
  { name: 'Rasalgethi', description: '정보 전달형', gender: 'male' },
  { name: 'Laomedeia', description: '경쾌한 발성', gender: 'female' },
  { name: 'Achernar', description: '부드러운 발성', gender: 'female' },
  { name: 'Alnilam', description: '단단한 발성', gender: 'male' },
  { name: 'Schedar', description: '고른 발성', gender: 'male' },
  { name: 'Gacrux', description: '성숙한 발성', gender: 'female' },
  { name: 'Pulcherrima', description: '앞으로 나아가는 발성', gender: 'female' },
  { name: 'Zubenelgenubi', description: '캐주얼한 말투', gender: 'male' },
  { name: 'Vindemiatrix', description: '온화한 말투', gender: 'female' },
  { name: 'Sadachbia', description: '생동감 있는 발성' },
  { name: 'Sadaltager', description: '지식 전달형', gender: 'male' },
];

export type GeminiErrorCode =
  | 'NO_KEY'
  | 'AUTH'
  | 'RATE_LIMIT'
  | 'MODEL'
  | 'NETWORK'
  | 'SERVER'
  | 'BAD_RESPONSE'
  | 'ABORTED';

export class GeminiTtsError extends Error {
  readonly code: GeminiErrorCode;
  readonly userMessage: string;
  readonly status?: number;

  constructor(code: GeminiErrorCode, userMessage: string, status?: number) {
    super(userMessage);
    this.name = 'GeminiTtsError';
    this.code = code;
    this.userMessage = userMessage;
    this.status = status;
  }
}

function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === 'AbortError') ||
    (error instanceof Error && error.name === 'AbortError')
  );
}

function geminiVoices(): TtsVoice[] {
  return GEMINI_VOICES.map((voice) => ({
    id: `gemini:${voice.name}`,
    engine: 'gemini',
    name: voice.name,
    lang: 'en-US',
    gender: voice.gender,
    natural: true,
    description: voice.description,
  }));
}

function extractAudioBase64(value: unknown): string | null {
  if (!value || typeof value !== 'object') return null;
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = extractAudioBase64(item);
      if (found) return found;
    }
    return null;
  }
  const record = value as Record<string, unknown>;
  if (record.type === 'audio' && typeof record.data === 'string') {
    return record.data;
  }
  if (
    record.output_audio &&
    typeof record.output_audio === 'object' &&
    typeof (record.output_audio as { data?: unknown }).data === 'string'
  ) {
    return (record.output_audio as { data: string }).data;
  }
  for (const item of Object.values(record)) {
    const found = extractAudioBase64(item);
    if (found) return found;
  }
  return null;
}

function base64ToBlob(base64: string): Blob {
  let binary: string;
  try {
    binary = atob(base64);
  } catch {
    throw new GeminiTtsError(
      'BAD_RESPONSE',
      'Gemini가 보낸 오디오를 읽지 못했습니다. 잠시 후 다시 시도해 주세요.',
    );
  }
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new Blob([bytes], { type: 'audio/wav' });
}

function mapStatus(status: number, detail = ''): GeminiTtsError {
  const normalized = detail.toLowerCase();
  if (
    status === 400 &&
    /api key not valid|api_key_invalid|api key expired|invalid api key/.test(
      normalized,
    )
  ) {
    return new GeminiTtsError(
      'AUTH',
      'Gemini API 키가 올바르지 않습니다. 설정에서 키를 다시 확인해 주세요.',
      status,
    );
  }
  if (status === 400) {
    return new GeminiTtsError(
      'BAD_RESPONSE',
      'Gemini가 요청을 처리하지 못했습니다. 문장을 확인하거나 잠시 후 다시 시도해 주세요.',
      status,
    );
  }
  if (status === 401) {
    return new GeminiTtsError(
      'AUTH',
      'Gemini API 키가 올바르지 않습니다. 설정에서 키를 다시 확인해 주세요.',
      status,
    );
  }
  if (status === 403) {
    return new GeminiTtsError(
      'AUTH',
      'Gemini API 키의 권한을 확인해 주세요. 키 제한이나 프로젝트 설정이 막고 있을 수 있습니다.',
      status,
    );
  }
  if (status === 404) {
    return new GeminiTtsError(
      'MODEL',
      'Gemini TTS 모델을 찾을 수 없습니다. 앱을 최신 버전으로 업데이트해 주세요.',
      status,
    );
  }
  if (status === 429) {
    return new GeminiTtsError(
      'RATE_LIMIT',
      'Gemini 무료 사용량 한도에 도달했습니다. 잠시 후 다시 시도하거나 기본 음성으로 재생합니다.',
      status,
    );
  }
  if (status >= 500) {
    return new GeminiTtsError(
      'SERVER',
      'Gemini 서버가 잠시 응답하지 않습니다. 기본 음성으로 재생합니다.',
      status,
    );
  }
  return new GeminiTtsError(
    'SERVER',
    `Gemini 요청에 실패했습니다. (${status}) 기본 음성으로 재생합니다.`,
    status,
  );
}

function playAudioBlob(
  blob: Blob,
  options: SpeakOptions,
  onAudio: (audio: HTMLAudioElement | null) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (options.signal.aborted) {
      reject(new GeminiTtsError('ABORTED', '재생이 취소되었습니다.'));
      return;
    }
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    onAudio(audio);
    audio.playbackRate = clamp(options.rate, 0.6, 1.2);
    audio.volume = clamp(options.volume, 0, 1);

    let settled = false;
    const cleanup = () => {
      options.signal.removeEventListener('abort', onAbort);
      audio.onended = null;
      audio.onerror = null;
      URL.revokeObjectURL(url);
      onAudio(null);
    };
    const finish = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };
    const fail = (error: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    };
    const onAbort = () => {
      audio.pause();
      fail(new GeminiTtsError('ABORTED', '재생이 취소되었습니다.'));
    };

    options.signal.addEventListener('abort', onAbort, { once: true });
    audio.onended = finish;
    audio.onerror = () =>
      fail(
        new GeminiTtsError(
          'BAD_RESPONSE',
          'Gemini 오디오를 재생하지 못했습니다. 기본 음성으로 재생합니다.',
        ),
      );
    audio.play().catch((error) => {
      fail(
        new GeminiTtsError(
          'NETWORK',
          error instanceof Error && error.name === 'NotAllowedError'
            ? '브라우저가 자동 재생을 막았습니다. 화면을 한 번 클릭한 뒤 다시 시도해 주세요.'
            : 'Gemini 오디오를 재생하지 못했습니다. 기본 음성으로 재생합니다.',
        ),
      );
    });
  });
}

export class GeminiTtsEngine implements TtsEngine {
  readonly id = 'gemini' as const;
  private currentAudio: HTMLAudioElement | null = null;
  private currentAbort: AbortController | null = null;
  private readonly prefetchAborts = new Set<AbortController>();

  constructor(
    private readonly getApiKey: () => string | null,
    private readonly getModel: () => string,
  ) {}

  async listVoices(): Promise<TtsVoice[]> {
    return geminiVoices();
  }

  private cacheKey(text: string, voice: string): string {
    return `gemini|${this.getModel()}|${voice}|${hashString(`${STYLE}|${text}`)}|${text.length}`;
  }

  private async requestAudio(
    text: string,
    voiceId: string,
    signal: AbortSignal,
    mode: 'playback' | 'prefetch' = 'playback',
  ): Promise<Blob> {
    const apiKey = this.getApiKey()?.trim();
    if (!apiKey) {
      throw new GeminiTtsError(
        'NO_KEY',
        'Gemini API 키가 없습니다. 설정에서 키를 입력해 주세요.',
      );
    }
    const voice = voiceId.replace(/^gemini:/, '') || 'Kore';
    const cacheKey = this.cacheKey(text, voice);
    const cached = await getCachedAudio(cacheKey);
    if (cached) return cached;

    const controller = new AbortController();
    if (mode === 'playback') {
      this.currentAbort = controller;
    } else {
      this.prefetchAborts.add(controller);
    }
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    const onAbort = () => controller.abort();
    signal.addEventListener('abort', onAbort, { once: true });

    try {
      const response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          model: this.getModel(),
          input: [
            {
              type: 'user_input',
              content: [
                {
                  type: 'text',
                  text,
                  annotations: [{ type: 'speech_metadata', style: STYLE }],
                },
              ],
            },
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [{ voice }],
          },
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const detail =
          typeof response.text === 'function'
            ? await response.text().catch(() => '')
            : '';
        throw mapStatus(response.status, detail);
      }

      const json = (await response.json()) as unknown;
      const audioBase64 = extractAudioBase64(json);
      if (!audioBase64) {
        throw new GeminiTtsError(
          'BAD_RESPONSE',
          'Gemini 응답에서 오디오를 찾지 못했습니다. 기본 음성으로 재생합니다.',
        );
      }
      const blob = base64ToBlob(audioBase64);
      await putCachedAudio(cacheKey, blob);
      return blob;
    } catch (error) {
      if (error instanceof GeminiTtsError) throw error;
      if (signal.aborted) {
        throw new GeminiTtsError('ABORTED', '재생이 취소되었습니다.');
      }
      if (isAbortError(error)) {
        throw new GeminiTtsError(
          'NETWORK',
          'Gemini 응답이 너무 늦습니다. 기본 음성으로 재생합니다.',
        );
      }
      throw new GeminiTtsError(
        'NETWORK',
        'Gemini에 연결하지 못했습니다. 인터넷 연결이나 학교 네트워크를 확인해 주세요.',
      );
    } finally {
      window.clearTimeout(timeout);
      signal.removeEventListener('abort', onAbort);
      if (mode === 'playback' && this.currentAbort === controller) {
        this.currentAbort = null;
      }
      this.prefetchAborts.delete(controller);
    }
  }

  async speak(text: string, options: SpeakOptions): Promise<void> {
    if (options.signal.aborted) {
      throw new GeminiTtsError('ABORTED', '재생이 취소되었습니다.');
    }
    const blob = await this.requestAudio(text, options.voiceId, options.signal);
    if (options.signal.aborted) {
      throw new GeminiTtsError('ABORTED', '재생이 취소되었습니다.');
    }
    await playAudioBlob(blob, options, (audio) => {
      this.currentAudio = audio;
    });
  }

  async prefetch(text: string, voiceId: string): Promise<void> {
    const controller = new AbortController();
    await this.requestAudio(text, voiceId, controller.signal, 'prefetch');
  }

  pause(): void {
    this.currentAudio?.pause();
  }

  resume(): void {
    this.currentAudio?.play().catch(() => undefined);
  }

  cancel(): void {
    this.currentAbort?.abort();
    this.currentAbort = null;
    for (const controller of this.prefetchAborts) controller.abort();
    this.prefetchAborts.clear();
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio = null;
    }
  }
}

export async function testGeminiConnection(
  apiKey: string,
  model: string,
  signal: AbortSignal,
): Promise<void> {
  const engine = new GeminiTtsEngine(
    () => apiKey,
    () => model,
  );
  await engine.speak('Hello. This is a test of the Gemini voice.', {
    voiceId: 'gemini:Kore',
    rate: 1,
    volume: 1,
    signal,
  });
}
