import type { SpeakOptions, TtsEngine, TtsVoice } from './types';
import { BrowserTtsEngine } from './browser';
import { GeminiTtsEngine, GeminiTtsError } from './gemini';

type RouterOptions = {
  getApiKey: () => string | null;
  getModel: () => string;
  onNotice?: (message: string) => void;
};

export class TtsRouter implements TtsEngine {
  readonly id = 'router' as const;
  private readonly browser = new BrowserTtsEngine();
  private readonly gemini: GeminiTtsEngine;
  private active: TtsEngine = this.browser;
  private cooldownUntil = 0;
  private cooldownNotified = false;
  private lastKey: string | null = null;
  private lastModel: string | null = null;

  constructor(private readonly options: RouterOptions) {
    this.gemini = new GeminiTtsEngine(options.getApiKey, options.getModel);
  }

  private syncConfig(): void {
    const key = this.options.getApiKey()?.trim() ?? '';
    const model = this.options.getModel();
    if (key !== this.lastKey || model !== this.lastModel) {
      this.lastKey = key;
      this.lastModel = model;
      this.cooldownUntil = 0;
      this.cooldownNotified = false;
    }
  }

  hasGemini(): boolean {
    this.syncConfig();
    return Boolean(this.options.getApiKey()?.trim());
  }

  async listVoices(): Promise<TtsVoice[]> {
    this.syncConfig();
    const browserVoices = await this.browser.listVoices();
    if (!this.hasGemini()) return browserVoices;
    return [...browserVoices, ...(await this.gemini.listVoices())];
  }

  async speak(text: string, speakOptions: SpeakOptions): Promise<void> {
    this.syncConfig();
    if (speakOptions.voiceId.startsWith('gemini:')) {
      if (!this.hasGemini()) {
        if (!this.cooldownNotified) {
          this.options.onNotice?.(
            'Gemini API 키가 없어 기본 음성으로 재생합니다. 설정에서 키를 입력해 주세요.',
          );
          this.cooldownNotified = true;
        }
        this.cooldownUntil = Date.now() + 60_000;
        this.active = this.browser;
        return this.browser.speak(text, {
          ...speakOptions,
          voiceId: speakOptions.fallbackVoiceId ?? 'browser:default',
        });
      }

      if (Date.now() < this.cooldownUntil) {
        if (!this.cooldownNotified) {
          this.options.onNotice?.(
            'Gemini 연결이 잠시 어려워 기본 음성으로 재생합니다.',
          );
          this.cooldownNotified = true;
        }
        this.active = this.browser;
        return this.browser.speak(text, {
          ...speakOptions,
          voiceId: speakOptions.fallbackVoiceId ?? 'browser:default',
        });
      }

      this.active = this.gemini;
      try {
        return await this.gemini.speak(text, speakOptions);
      } catch (error) {
        if (error instanceof GeminiTtsError && error.code === 'ABORTED') {
          throw error;
        }
        const message =
          error instanceof GeminiTtsError
            ? error.userMessage
            : 'Gemini 음성을 재생하지 못했습니다.';
        this.cooldownUntil =
          Date.now() +
          (error instanceof GeminiTtsError &&
          (error.code === 'AUTH' || error.code === 'MODEL')
            ? 5 * 60_000
            : 60_000);
        this.cooldownNotified = true;
        this.options.onNotice?.(`${message} 기본 음성으로 재생합니다.`);
        this.active = this.browser;
        return this.browser.speak(text, {
          ...speakOptions,
          voiceId: speakOptions.fallbackVoiceId ?? 'browser:default',
        });
      }
    }

    this.active = this.browser;
    return this.browser.speak(text, speakOptions);
  }

  async prefetch(text: string, voiceId: string): Promise<void> {
    this.syncConfig();
    if (!voiceId.startsWith('gemini:') || !this.hasGemini()) return;
    if (Date.now() < this.cooldownUntil) return;
    await this.gemini.prefetch(text, voiceId);
  }

  pause(): void {
    this.active.pause();
  }

  resume(): void {
    this.active.resume();
  }

  cancel(): void {
    this.browser.cancel();
    this.gemini.cancel();
    this.active = this.browser;
  }
}
