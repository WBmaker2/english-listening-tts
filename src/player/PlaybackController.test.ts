import { describe, expect, it, vi } from 'vitest';
import { PlaybackController } from './PlaybackController';
import type { TtsEngine, SpeakOptions, TtsVoice } from '../tts';
import { buildQueue, buildSingleItem } from './queue';
import type { Sentence } from '../types';

class FakeEngine implements TtsEngine {
  readonly id = 'browser' as const;
  calls: string[] = [];
  paused = 0;
  resumed = 0;
  canceled = 0;
  private resolvers: Array<() => void> = [];

  async listVoices(): Promise<TtsVoice[]> {
    return [];
  }

  speak(text: string, options: SpeakOptions): Promise<void> {
    this.calls.push(text);
    return new Promise((resolve, reject) => {
      this.resolvers.push(resolve);
      options.signal.addEventListener(
        'abort',
        () => reject(new DOMException('aborted', 'AbortError')),
        { once: true },
      );
    });
  }

  resolveNext(): void {
    this.resolvers.shift()?.();
  }

  pause(): void {
    this.paused += 1;
  }

  resume(): void {
    this.resumed += 1;
  }

  cancel(): void {
    this.canceled += 1;
  }
}

const sentences: Sentence[] = [
  { id: 'a', text: 'First sentence.' },
  { id: 'b', text: 'Second sentence.' },
];

describe('PlaybackController', () => {
  it('plays a single item and finishes', async () => {
    const engine = new FakeEngine();
    const controller = new PlaybackController(engine);
    controller.startSingle(buildSingleItem(sentences[0]!, 0));
    expect(controller.getSnapshot().status).toBe('playing');
    expect(engine.calls).toEqual(['First sentence.']);

    engine.resolveNext();
    await vi.waitFor(() => {
      expect(controller.getSnapshot().status).toBe('finished');
    });
    controller.destroy();
  });

  it('speaks the pronunciation override instead of the display text', async () => {
    const engine = new FakeEngine();
    const controller = new PlaybackController(engine);
    controller.startSingle(
      buildSingleItem(
        { id: 'c', text: 'I read the book.', speakText: 'I red the book.' },
        0,
      ),
    );
    expect(engine.calls).toEqual(['I red the book.']);
    controller.destroy();
  });

  it('pauses and resumes the current engine', () => {
    const engine = new FakeEngine();
    const controller = new PlaybackController(engine);
    controller.startSingle(buildSingleItem(sentences[0]!, 0));
    controller.pause();
    expect(controller.getSnapshot().status).toBe('paused');
    expect(engine.paused).toBe(1);
    controller.resume();
    expect(controller.getSnapshot().status).toBe('playing');
    expect(engine.resumed).toBe(1);
    controller.destroy();
  });

  it('stops and clears the queue', () => {
    const engine = new FakeEngine();
    const controller = new PlaybackController(engine);
    controller.startSingle(buildSingleItem(sentences[0]!, 0));
    controller.stop();
    expect(controller.getSnapshot().status).toBe('idle');
    expect(controller.getSnapshot().items).toHaveLength(0);
    expect(engine.canceled).toBeGreaterThanOrEqual(1);
    controller.destroy();
  });

  it('moves to the next item', () => {
    const engine = new FakeEngine();
    const controller = new PlaybackController(engine);
    controller.start(buildQueue(sentences, { repeatCount: 1, shuffle: false, gapSeconds: 3 }), 0);
    controller.next();
    expect(engine.calls).toEqual(['First sentence.', 'Second sentence.']);
    controller.destroy();
  });

  it('emits snapshots to subscribers', () => {
    const engine = new FakeEngine();
    const controller = new PlaybackController(engine);
    const listener = vi.fn();
    const unsubscribe = controller.subscribe(listener);
    expect(listener).toHaveBeenCalled();
    controller.startSingle(buildSingleItem(sentences[0]!, 0));
    expect(listener).toHaveBeenCalled();
    unsubscribe();
    controller.destroy();
  });
});
