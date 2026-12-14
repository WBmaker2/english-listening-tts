import type { TtsEngine } from '../tts';
import type { Speaker } from '../types';
import type { QueueItem } from './queue';
import { gapAfterItem } from './queue';

export type PlaybackStatus = 'idle' | 'playing' | 'paused' | 'gap' | 'finished';

export type PlaybackOptions = {
  voiceId: string;
  voiceBySpeaker?: Partial<Record<Speaker, string>>;
  fallbackBySpeaker?: Partial<Record<Speaker, string>>;
  rate: number;
  volume: number;
  gapSeconds: number;
};

export type PlaybackSnapshot = {
  status: PlaybackStatus;
  items: QueueItem[];
  currentIndex: number;
  currentItem: QueueItem | null;
  gapRemainingMs: number;
  error: string | null;
};

type Listener = (snapshot: PlaybackSnapshot) => void;

function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === 'AbortError') ||
    (error instanceof Error && error.name === 'AbortError')
  );
}

export class PlaybackController {
  private engine: TtsEngine;
  private options: PlaybackOptions = {
    voiceId: 'browser:default',
    rate: 0.9,
    volume: 1,
    gapSeconds: 3,
  };
  private items: QueueItem[] = [];
  private index = 0;
  private status: PlaybackStatus = 'idle';
  private error: string | null = null;
  private gapRemainingMs = 0;
  private startedAt: number | null = null;
  private pausedFrom: 'playing' | 'gap' | null = null;
  private runId = 0;
  private abort: AbortController | null = null;
  private gapTimer: number | null = null;
  private gapResolve: ((completed: boolean) => void) | null = null;
  private listeners = new Set<Listener>();
  private destroyed = false;

  constructor(engine: TtsEngine) {
    this.engine = engine;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): PlaybackSnapshot {
    return {
      status: this.status,
      items: this.items,
      currentIndex: this.index,
      currentItem: this.items[this.index] ?? null,
      gapRemainingMs: this.gapRemainingMs,
      error: this.error,
    };
  }

  setEngine(engine: TtsEngine): void {
    this.engine = engine;
  }

  setOptions(options: Partial<PlaybackOptions>): void {
    this.options = { ...this.options, ...options };
  }

  start(items: QueueItem[], startIndex = 0): void {
    this.begin(items, startIndex);
  }

  startSingle(item: QueueItem): void {
    this.begin([item], 0);
  }

  toggle(): void {
    if (this.status === 'playing') {
      this.pause();
      return;
    }
    if (this.status === 'paused') {
      this.resume();
      return;
    }
    if (this.items.length > 0) {
      this.beginAt(this.status === 'finished' ? 0 : this.index);
    }
  }

  pause(): void {
    if (this.status === 'playing') {
      this.engine.pause();
      this.pausedFrom = 'playing';
      this.status = 'paused';
      this.emit();
      return;
    }
    if (this.status === 'gap') {
      this.clearGapTimer();
      this.pausedFrom = 'gap';
      this.status = 'paused';
      this.emit();
    }
  }

  resume(): void {
    if (this.status !== 'paused') return;
    if (this.pausedFrom === 'gap') {
      this.status = 'gap';
      this.startGapTicker(this.runId);
      this.emit();
      return;
    }
    this.engine.resume();
    this.status = 'playing';
    this.startedAt = Date.now();
    this.pausedFrom = null;
    this.emit();
  }

  stop(): void {
    this.runId += 1;
    this.stopInternal();
    this.items = [];
    this.index = 0;
    this.status = 'idle';
    this.error = null;
    this.gapRemainingMs = 0;
    this.startedAt = null;
    this.emit();
  }

  finish(): void {
    this.runId += 1;
    this.stopInternal();
    this.status = this.items.length > 0 ? 'finished' : 'idle';
    this.gapRemainingMs = 0;
    this.emit();
  }

  next(): void {
    if (this.items.length === 0) return;
    if (this.index >= this.items.length - 1) {
      this.finish();
      return;
    }
    this.beginAt(this.index + 1);
  }

  previous(): void {
    if (this.items.length === 0) return;
    if (
      this.startedAt &&
      Date.now() - this.startedAt > 500 &&
      (this.status === 'playing' || this.status === 'paused' || this.status === 'gap')
    ) {
      this.replay();
      return;
    }
    this.beginAt(Math.max(0, this.index - 1));
  }

  replay(): void {
    if (this.items.length === 0) return;
    this.beginAt(this.index);
  }

  destroy(): void {
    this.destroyed = true;
    this.stop();
    this.listeners.clear();
  }

  private begin(items: QueueItem[], startIndex: number): void {
    this.beginAt(startIndex, items);
  }

  private beginAt(index: number, items = this.items): void {
    if (this.destroyed || items.length === 0) return;
    this.runId += 1;
    this.stopInternal();
    this.items = items;
    this.index = Math.min(items.length - 1, Math.max(0, index));
    this.status = 'playing';
    this.error = null;
    this.gapRemainingMs = 0;
    this.pausedFrom = null;
    this.emit();
    void this.loop(this.runId);
  }

  private async loop(token: number): Promise<void> {
    while (this.index < this.items.length) {
      if (token !== this.runId) return;
      const item = this.items[this.index];
      if (!item) return;

      const abort = new AbortController();
      this.abort = abort;
      this.startedAt = Date.now();
      this.status = 'playing';
      this.emit();

      try {
        await this.engine.speak(item.speakText, {
          voiceId: this.voiceFor(item),
          fallbackVoiceId: this.fallbackVoiceFor(item),
          rate: this.options.rate,
          volume: this.options.volume,
          signal: abort.signal,
        });
      } catch (error) {
        if (token !== this.runId || abort.signal.aborted || isAbortError(error)) {
          return;
        }
        this.error =
          error instanceof Error
            ? error.message
            : '음성을 재생하지 못했습니다. 다시 시도해 주세요.';
        this.status = 'idle';
        this.abort = null;
        this.emit();
        return;
      }

      if (token !== this.runId) return;
      this.abort = null;

      const next = this.items[this.index + 1];
      if (!next) {
        this.status = 'finished';
        this.gapRemainingMs = 0;
        this.emit();
        return;
      }

      const prefetch = this.engine.prefetch?.(
        next.speakText,
        this.voiceFor(next),
      );
      prefetch?.catch(() => undefined);

      const gap = gapAfterItem(item, next);
      this.status = 'gap';
      this.gapRemainingMs = gap;
      this.emit();
      const completed = await this.waitGap(gap, token);
      if (!completed || token !== this.runId) return;
      this.index += 1;
      this.emit();
    }
  }

  private waitGap(ms: number, token: number): Promise<boolean> {
    return new Promise((resolve) => {
      this.gapResolve = resolve;
      this.gapRemainingMs = ms;
      this.startGapTicker(token);
    });
  }

  private startGapTicker(token: number): void {
    this.clearGapTimer();
    const end = Date.now() + this.gapRemainingMs;
    this.gapTimer = window.setInterval(() => {
      if (token !== this.runId) {
        this.finishGap(false);
        return;
      }
      if (this.status === 'paused') return;
      this.gapRemainingMs = Math.max(0, end - Date.now());
      this.emit();
      if (this.gapRemainingMs <= 0) {
        this.finishGap(true);
      }
    }, 100);
  }

  private finishGap(completed: boolean): void {
    this.clearGapTimer();
    this.gapRemainingMs = 0;
    const resolve = this.gapResolve;
    this.gapResolve = null;
    resolve?.(completed);
  }

  private clearGapTimer(): void {
    if (this.gapTimer !== null) {
      window.clearInterval(this.gapTimer);
      this.gapTimer = null;
    }
  }

  private voiceFor(item: QueueItem): string {
    if (item.speaker) {
      const voice = this.options.voiceBySpeaker?.[item.speaker];
      if (voice) return voice;
    }
    return this.options.voiceId;
  }

  private fallbackVoiceFor(item: QueueItem): string | undefined {
    if (!item.speaker) return undefined;
    return this.options.fallbackBySpeaker?.[item.speaker];
  }

  private stopInternal(): void {
    this.abort?.abort();
    this.abort = null;
    this.clearGapTimer();
    this.gapResolve?.(false);
    this.gapResolve = null;
    this.pausedFrom = null;
    this.engine.cancel();
  }

  private emit(): void {
    const snapshot = this.getSnapshot();
    for (const listener of this.listeners) listener(snapshot);
  }
}
