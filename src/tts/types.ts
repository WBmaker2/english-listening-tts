export type TtsEngineId = 'browser' | 'gemini' | 'router';

export type TtsVoice = {
  id: string;
  engine: 'browser' | 'gemini';
  name: string;
  lang: string;
  gender?: 'female' | 'male' | 'neutral';
  natural?: boolean;
  description?: string;
};

export type SpeakOptions = {
  voiceId: string;
  fallbackVoiceId?: string;
  rate: number;
  volume: number;
  signal: AbortSignal;
};

export interface TtsEngine {
  readonly id: TtsEngineId;
  listVoices(): Promise<TtsVoice[]>;
  speak(text: string, options: SpeakOptions): Promise<void>;
  pause(): void;
  resume(): void;
  cancel(): void;
  prefetch?(text: string, voiceId: string): Promise<void>;
}
